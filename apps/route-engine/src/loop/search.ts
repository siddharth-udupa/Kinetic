import { MAX_LOOP_ROUTES } from "@repo/validation"
import { destination, type GeoPoint } from "../geo/index.js"
import { ValhallaError } from "../valhalla/index.js"
import { canCall, stopBudget } from "./budget.js"
import { routeCandidate, type CandidateContext } from "./candidate.js"
import {
  ALTERNATIVE_START_COUNT,
  ALTERNATIVE_START_DISTANCE_MAX_METERS,
  ALTERNATIVE_START_DISTANCE_MIN_METERS,
  ALTERNATIVE_START_DISTANCE_RATIO,
  ALTERNATIVE_START_SEEDS,
  CANDIDATE_CONCURRENCY,
  CORRECTION_RADIUS_MAX,
  CORRECTION_RADIUS_MIN,
  MAX_CORRECTIONS,
  MAX_REFINE_DISTANCE_ERROR,
  MAX_REPAIRS,
  TARGET_TOLERANCE,
} from "./config.js"
import {
  rejectionCodes,
  type createRouteMatcher,
  type RejectionCode,
} from "./quality.js"
import { repairSeed } from "./repair.js"
import { buildCandidateRequest } from "./request.js"
import {
  generateCandidateSeeds,
  scaleSeed,
} from "./shapes.js"
import type { Candidate, CandidateSeed } from "./types.js"

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value))
}

function compareCandidates(a: Candidate, b: Candidate): number {
  return (
    a.score - b.score ||
    a.accuracy - b.accuracy ||
    a.repeatedRoadFraction - b.repeatedRoadFraction ||
    a.seed.id.localeCompare(b.seed.id)
  )
}

/** Nearby points to try when the requested start yields no clean loop. */
function alternativeOrigins(
  origin: GeoPoint,
  targetDistanceMeters: number
): GeoPoint[] {
  const distance = clamp(
    targetDistanceMeters * ALTERNATIVE_START_DISTANCE_RATIO,
    ALTERNATIVE_START_DISTANCE_MIN_METERS,
    ALTERNATIVE_START_DISTANCE_MAX_METERS
  )

  return Array.from(
    { length: ALTERNATIVE_START_COUNT },
    (_, index) =>
      destination(origin, (index * 360) / ALTERNATIVE_START_COUNT, distance)
  )
}

type RouteBatch = {
  upstreamError?: ValhallaError
  candidates: Candidate[]
  stoppedEarly: boolean
}

/**
 * Routes seeds with a small worker pool. A fatal transport error stops new
 * calls but keeps whatever completed, because the ranking can still use them.
 * A full wave of transport failures means the instance itself is unhealthy, so
 * the batch stops and the error surfaces as a `502` instead of a misleading
 * `no_candidate` after the whole budget has been spent.
 */
async function routeSeeds(
  context: CandidateContext,
  seeds: CandidateSeed[]
): Promise<RouteBatch> {
  const candidates: Candidate[] = []
  let stoppedEarly = false
  let failed: unknown
  let circuitBroken: ValhallaError | undefined
  let lastTransportFailure: ValhallaError | undefined
  let consecutiveTransportFailures = 0
  let nextIndex = 0
  const failureLimit = Math.min(CANDIDATE_CONCURRENCY, seeds.length)

  async function worker(): Promise<void> {
    while (true) {
      if (failed !== undefined || circuitBroken !== undefined) {
        return
      }

      const index = nextIndex++
      if (index >= seeds.length) return

      if (!canCall(context.budget)) {
        stoppedEarly = true
        return
      }

      try {
        const candidate = await routeCandidate(context, seeds[index])
        consecutiveTransportFailures = 0
        if (candidate) {
          candidates.push(candidate)
        } else if (!canCall(context.budget)) {
          stoppedEarly = true
          return
        }
      } catch (error) {
        // Unexpected errors are bugs, not a bad seed; surface them.
        if (!(error instanceof ValhallaError)) {
          failed = error
          stoppedEarly = true
          stopBudget(context.budget)
          return
        }
        // Valhalla answered with a rejection for this seed (a bad via, an
        // unroutable waypoint) rather than failing as a service.
        if (error.rejection) {
          consecutiveTransportFailures = 0
          continue
        }

        lastTransportFailure = error
        consecutiveTransportFailures += 1
        if (error.code === "unreachable" || error.code === "invalid_response" ||
          (error.code === "http" && (error.statusCode ?? 500) < 500) ||
          consecutiveTransportFailures >= failureLimit) {
          circuitBroken = error
          stoppedEarly = true
          stopBudget(context.budget)
          return
        }
      }
    }
  }

  const workerCount = Math.min(CANDIDATE_CONCURRENCY, seeds.length)
  await Promise.all(
    Array.from({ length: workerCount }, () => worker())
  )

  if (failed !== undefined) throw failed
  const upstreamError = circuitBroken ?? (candidates.length ? undefined : lastTransportFailure)
  return { candidates, stoppedEarly, upstreamError }
}

export type LoopSearchResult = {
  /** Every routed candidate, best score first, including rejected ones. */
  ranked: Candidate[]
  /** Clean, distinct candidates that passed every gate, best first. */
  accepted: Candidate[]
  candidateCount: number
  routedCount: number
  refinedCount: number
  repairCount: number
  alternativeStartCount: number
  stoppedEarly: boolean
  rejectionCounts: Record<RejectionCode, number>
}

function emptyRejectionCounts(): Record<RejectionCode, number> {
  return {
    distance: 0,
    overlap: 0,
    self_intersection: 0,
    compactness: 0,
    turns: 0,
  }
}

export async function searchLoops(
  context: CandidateContext,
  random: () => number,
  candidateCount: number,
  routesLookAlike: ReturnType<typeof createRouteMatcher>
): Promise<LoopSearchResult> {
  const ranked: Candidate[] = []
  const rejectionCounts = emptyRejectionCounts()
  const codes = new Map<Candidate, RejectionCode[]>()
  const attemptedRepairs = new Set<string>()
  let accepted: Candidate[] = []
  let stoppedEarly = false
  let generatedCount = 0
  let repairCount = 0
  let refinedCount = 0
  let alternativeStartCount = 0

  async function runBatch(seeds: CandidateSeed[]): Promise<Candidate[]> {
    if (!seeds.length || !canCall(context.budget)) return []
    generatedCount += seeds.length
    const batch = await routeSeeds(context, seeds)
    context.budget.signal?.throwIfAborted()
    stoppedEarly ||= batch.stoppedEarly
    for (const candidate of batch.candidates) {
      const reasons = rejectionCodes(candidate)
      codes.set(candidate, reasons)
      for (const reason of reasons) rejectionCounts[reason]++
      ranked.push(candidate)
    }
    ranked.sort(compareCandidates)
    accepted = []
    for (const candidate of ranked) {
      if (codes.get(candidate)?.length) continue
      if (!accepted.some((other) => routesLookAlike(candidate, other))) {
        accepted.push(candidate)
      }
      if (accepted.length === MAX_LOOP_ROUTES) break
    }
    if (batch.upstreamError) {
      if (!accepted.length) throw batch.upstreamError
      stoppedEarly = true
      stopBudget(context.budget)
    }
    return batch.candidates
  }

  function freshSeeds(origin: GeoPoint, count: number) {
    return generateCandidateSeeds(origin, context.targetDistanceMeters, count, random, generatedCount)
  }

  async function refineDistance(pool: Candidate[]): Promise<void> {
    if (!canCall(context.budget)) return
    if (
      accepted.length === MAX_LOOP_ROUTES &&
      accepted.every((route) => route.accuracy <= TARGET_TOLERANCE)
    ) {
      return
    }

    const targets = pool.filter((candidate) =>
      candidate.seed.correction === 1 &&
      candidate.accuracy > TARGET_TOLERANCE &&
      candidate.accuracy <= MAX_REFINE_DISTANCE_ERROR &&
      codes.get(candidate)?.every((reason) => reason === "distance")
    ).slice(0, MAX_CORRECTIONS)
    const seeds = targets.map((candidate) => {
      const factor = clamp(
        context.targetDistanceMeters / candidate.distanceMeters,
        CORRECTION_RADIUS_MIN,
        CORRECTION_RADIUS_MAX
      )
      return scaleSeed(candidate.seed, factor)
    })
    refinedCount += seeds.length
    await runBatch(seeds)
  }

  async function tryCircuits(): Promise<Candidate[]> {
    const batch = await runBatch(freshSeeds(context.origin, candidateCount))
    if (accepted.length === MAX_LOOP_ROUTES || !canCall(context.budget)) {
      return batch
    }

    const repairs: CandidateSeed[] = []
    for (const candidate of batch.sort(compareCandidates)) {
      const reasons = codes.get(candidate)
      if (!reasons?.includes("overlap") && !reasons?.includes("self_intersection")) continue
      const seed = repairSeed(candidate, context.targetDistanceMeters)
      if (!seed) continue
      // Different seeds often snap to the same spur. Spend the repair budget
      // once per distinct reroute, including the snap policy, across both batches.
      const key = JSON.stringify(buildCandidateRequest(seed, context.profile, context.requestId))
      if (attemptedRepairs.has(key)) continue
      attemptedRepairs.add(key)
      repairs.push(seed)
      if (repairs.length === MAX_REPAIRS) break
    }
    repairCount += repairs.length
    await runBatch(repairs)
    return batch
  }

  const first = await tryCircuits()
  if (accepted.length < MAX_LOOP_ROUTES && first.length && canCall(context.budget)) {
    await tryCircuits()
  }
  await refineDistance(ranked)

  // A start on a cul-de-sac can route every seed and still yield no circuit.
  // Keep the requested start whenever it has even one clean route.
  if (!accepted.length) {
    for (const origin of alternativeOrigins(context.origin, context.targetDistanceMeters)) {
      if (!canCall(context.budget)) break
      alternativeStartCount++
      const nearby = await runBatch(freshSeeds(origin, ALTERNATIVE_START_SEEDS))
      await refineDistance(nearby.sort(compareCandidates))
      if (accepted.length) break
    }
  }

  return {
    ranked,
    accepted,
    candidateCount: generatedCount,
    routedCount: ranked.length,
    refinedCount,
    repairCount,
    alternativeStartCount,
    stoppedEarly: stoppedEarly || !canCall(context.budget),
    rejectionCounts,
  }
}
