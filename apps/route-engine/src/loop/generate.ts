import { randomInt } from "node:crypto"
import { encodePolyline } from "@repo/gpx"
import type { LoopRequest, LoopResponse, LoopRoute } from "@repo/validation"
import { distanceBetween } from "../geo/index.js"
import { createBudget } from "./budget.js"
import {
  ACCURACY_WARNING_THRESHOLD,
  CANDIDATE_COUNT,
  COMPACTNESS_WARNING_THRESHOLD,
  MAX_DISTANCE_METERS,
  MIN_DISTANCE_METERS,
  REPEATED_ROAD_WARNING_THRESHOLD,
  START_OFFSET_WARNING_METERS,
  clampDistance,
} from "./config.js"
import { LoopError } from "./errors.js"
import {
  isLineRoute,
  isUsableRoute,
  routesLookAlike,
} from "./quality.js"
import { mulberry32, resolveSeed } from "./random.js"
import { searchLoops, type LoopSearchResult } from "./search.js"
import type { Candidate } from "./types.js"

const STOPPED_EARLY_WARNING =
  "Stopped early; returning the best routes found so far."
const NO_CLEAN_WARNING =
  "No route met every quality check; returning the closest usable routes."
const SOME_IMPERFECT_WARNING =
  "Some routes did not meet every quality check; they are included so you still have options."
const LINE_WARNING =
  "Some routes go out and back on the same road because no more clean loops were available."

export type LoopDiagnostics = {
  candidateCount: number
  routedCount: number
  acceptedCount: number
  returnedCount: number
  refinedCount: number
  lineCount: number
  alternativeStartCount: number
  fallback: boolean
  stoppedEarly: boolean
  rejectionCounts: LoopSearchResult["rejectionCounts"]
}

export type GenerateLoopOptions = {
  requestId?: string
  /** Test hook; production always uses `CANDIDATE_COUNT`. */
  candidateCount?: number
  onDiagnostics?: (stats: LoopDiagnostics) => void
}

function toRoute(candidate: Candidate, rank: number): LoopRoute {
  return {
    rank,
    distanceMeters: Math.round(candidate.distanceMeters),
    durationSeconds: Math.round(candidate.durationSeconds),
    elevationGainMeters: candidate.elevationGainMeters,
    accuracy: Number(candidate.accuracy.toFixed(4)),
    loopiness: Number(candidate.loopiness.toFixed(4)),
    repeatedRoadPercent: Number(
      (candidate.repeatedRoadFraction * 100).toFixed(1)
    ),
    repeatedRoadMeters: Math.round(candidate.repeatedRoadMeters),
    selfIntersections: candidate.selfIntersections,
    sharpTurns: candidate.sharpTurns,
    uTurns: candidate.uTurns,
    score: Number(candidate.score.toFixed(4)),
    polyline: encodePolyline(candidate.shape),
  }
}

/**
 * Fills up to three slots by preference: clean loops, imperfect loops that are
 * still worth riding, out-and-back routes, then anything else that routed.
 * The final pass relaxes the duplicate check so a request still gets three
 * options when the graph only offers variations on one shape.
 */
function selectRoutes(
  ranked: Candidate[],
  accepted: Candidate[],
  limit = 3
): Candidate[] {
  const selected: Candidate[] = []

  function add(candidate: Candidate): void {
    if (selected.length >= limit) return
    if (selected.some((existing) => routesLookAlike(existing, candidate))) {
      return
    }
    selected.push(candidate)
  }

  for (const candidate of accepted) add(candidate)

  for (const candidate of ranked) {
    if (selected.length >= limit) break
    if (isLineRoute(candidate)) continue
    if (isUsableRoute(candidate)) add(candidate)
  }

  const lines = ranked
    .filter(isLineRoute)
    .sort(
      (a, b) =>
        a.accuracy - b.accuracy ||
        a.score - b.score ||
        a.seed.id.localeCompare(b.seed.id)
    )
  for (const candidate of lines) add(candidate)

  for (const candidate of ranked) add(candidate)

  // Last resort: fill the remaining slots even when the shapes are similar.
  if (selected.length < limit) {
    for (const candidate of ranked) {
      if (selected.length >= limit) break
      if (!selected.includes(candidate)) selected.push(candidate)
    }
  }

  return selected
}

export async function generateLoop(
  input: LoopRequest,
  options: GenerateLoopOptions = {}
): Promise<LoopResponse> {
  const requestId =
    options.requestId ?? `loop_${randomInt(0, 4_294_967_296)}`
  const targetDistanceMeters = clampDistance(input.distanceMeters)
  const seed = resolveSeed(input.seed)
  const random = mulberry32(seed)
  const warnings: string[] = []

  function warn(message: string): void {
    if (!warnings.includes(message)) warnings.push(message)
  }

  if (targetDistanceMeters !== input.distanceMeters) {
    warn(
      `Distance was clamped to the supported ${MIN_DISTANCE_METERS / 1_000}–${MAX_DISTANCE_METERS / 1_000} km range.`
    )
  }

  const search = await searchLoops(
    {
      origin: { lat: input.origin.lat, lng: input.origin.lon },
      profile: input.profile,
      targetDistanceMeters,
      requestId,
      budget: createBudget(),
    },
    random,
    options.candidateCount ?? CANDIDATE_COUNT
  )

  if (search.stoppedEarly) warn(STOPPED_EARLY_WARNING)

  const selected = selectRoutes(search.ranked, search.accepted)

  if (selected.length === 0) {
    throw new LoopError(
      "Could not build a usable route from this start point. Try a different distance or profile."
    )
  }

  const cleanCount = selected.filter((candidate) =>
    search.accepted.includes(candidate)
  ).length
  const lineCount = selected.filter(isLineRoute).length
  const imperfectCount = selected.length - cleanCount - lineCount
  const fallback = cleanCount < selected.length

  if (cleanCount === 0) {
    warn(NO_CLEAN_WARNING)
  } else if (imperfectCount > 0) {
    warn(SOME_IMPERFECT_WARNING)
  }
  if (lineCount > 0) warn(LINE_WARNING)

  if (selected.length < 3) {
    warn(
      `Only ${selected.length} route${selected.length === 1 ? "" : "s"} could be built from this start point.`
    )
  }

  const best = selected[0]

  const startOffsetMeters = distanceBetween(
    { lat: input.origin.lat, lng: input.origin.lon },
    best.shape[0]
  )
  if (startOffsetMeters > START_OFFSET_WARNING_METERS) {
    warn(
      `The route starts about ${Math.round(startOffsetMeters)} m from your location, on the nearest usable road.`
    )
  }

  if (best.accuracy > ACCURACY_WARNING_THRESHOLD) {
    warn(
      `Closest route is ${Math.round(best.accuracy * 100)}% away from the requested distance.`
    )
  }

  // Repeating road and a low compactness are what an out-and-back is. The
  // line warning above already explains the trade-off, so do not repeat it.
  if (!isLineRoute(best)) {
    if (best.repeatedRoadFraction > REPEATED_ROAD_WARNING_THRESHOLD) {
      warn("The best route repeats some of the same road.")
    }

    if (best.loopiness < COMPACTNESS_WARNING_THRESHOLD) {
      warn("The best route is less rounded than usual.")
    }
  }

  if (best.selfIntersections > 0) {
    warn("The best route crosses itself.")
  }

  const routes = selected.map((candidate, index) =>
    toRoute(candidate, index + 1)
  )

  options.onDiagnostics?.({
    candidateCount: search.candidateCount,
    routedCount: search.routedCount,
    acceptedCount: search.accepted.length,
    returnedCount: routes.length,
    refinedCount: search.refinedCount,
    lineCount: search.lineCount,
    alternativeStartCount: search.alternativeStartCount,
    fallback,
    stoppedEarly: search.stoppedEarly,
    rejectionCounts: search.rejectionCounts,
  })

  return {
    seed,
    profile: input.profile,
    requestedDistanceMeters: targetDistanceMeters,
    // The best route is mirrored at the top level so clients that only render
    // one loop keep working while the UI moves to the ranked `routes` list.
    distanceMeters: routes[0].distanceMeters,
    durationSeconds: routes[0].durationSeconds,
    elevationGainMeters: routes[0].elevationGainMeters,
    accuracy: routes[0].accuracy,
    loopiness: routes[0].loopiness,
    polyline: routes[0].polyline,
    routes,
    warnings,
  }
}
