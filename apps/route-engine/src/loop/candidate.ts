import type { RouteProfile } from "@repo/validation"
import {
  distanceBetween,
  distanceToShape,
  loopiness as shapeLoopiness,
  projectShape,
  shapeLength,
  shoelaceArea,
  type GeoPoint,
} from "../geo/index.js"
import { route, ValhallaError } from "../valhalla/index.js"
import { canCall, remainingBudgetMs } from "./budget.js"
import {
  ALTERNATIVE_START_DISTANCE_MAX_METERS,
  DEFAULT_ATTEMPT_TIMEOUT_MS,
  MAX_CLOSURE_METERS,
  MAX_RETRY_VIA_DISTANCE_METERS,
  MAX_ROUTE_LENGTH_RATIO,
  MAX_VIA_DISTANCE_METERS,
  MIN_ROUTE_LENGTH_RATIO,
} from "./config.js"
import { distanceAccuracy, elevationGain } from "./metrics.js"
import { analyseRoute, scoreCandidate } from "./quality.js"
import { buildCandidateRequest } from "./request.js"
import type { Budget, Candidate, CandidateSeed } from "./types.js"

export type CandidateContext = {
  origin: GeoPoint
  profile: RouteProfile
  targetDistanceMeters: number
  requestId: string
  budget: Budget
}

type RouteAttempt = {
  trip: Awaited<ReturnType<typeof route>>["trip"]
  allowedViaDistance: number
}

async function requestRoute(
  context: CandidateContext,
  seed: CandidateSeed,
  relaxed: boolean
): Promise<RouteAttempt> {
  const { profile, requestId, budget } = context

  budget.calls += 1
  const request = buildCandidateRequest(seed, profile, requestId, relaxed)
  const { trip } = await route(request, {
    requestId,
    signal: budget.signal,
    timeoutMs: Math.min(DEFAULT_ATTEMPT_TIMEOUT_MS, remainingBudgetMs(budget)),
  })

  return {
    trip,
    allowedViaDistance: relaxed ? MAX_RETRY_VIA_DISTANCE_METERS : MAX_VIA_DISTANCE_METERS,
  }
}

/**
 * Routes one seed and measures everything about the resulting shape. Returns
 * `null` for a route that cannot be used at all: a ferry crossing, a route far
 * outside the target, a via snapped somewhere else, or a shape that does not
 * come back to its start. Quality gates are applied later, after every
 * candidate has been routed, so the ranking can still see near misses.
 */
export async function routeCandidate(
  context: CandidateContext,
  seed: CandidateSeed
): Promise<Candidate | null> {
  const { targetDistanceMeters, budget } = context

  if (!canCall(budget)) return null

  let attempt: RouteAttempt
  try {
    attempt = await requestRoute(context, seed, false)
  } catch (error) {
    // Only "no suitable edges" can be rescued by a wider snap (171).
    if (!(error instanceof ValhallaError) || error.rejection !== "no_access" || !canCall(budget)) throw error
    attempt = await requestRoute(context, seed, true)
  }
  if (budget.signal?.aborted) return null

  const { trip, allowedViaDistance } = attempt
  const [leg] = trip.legs
  const shape = leg.points
  if (trip.summary.has_ferry || shape.length < 2) return null
  // A nearby seed can itself snap farther away. Bound both ends against
  // the athlete's pin, including after changing or repairing the seed.
  const finish = shape[shape.length - 1]
  const startOffsetMeters = distanceBetween(context.origin, shape[0])
  if (
    startOffsetMeters > ALTERNATIVE_START_DISTANCE_MAX_METERS ||
    distanceBetween(context.origin, finish) > ALTERNATIVE_START_DISTANCE_MAX_METERS
  ) return null
  const closure = distanceBetween(shape[0], finish)
  if (closure > MAX_CLOSURE_METERS) return null

  const measuredLength = shapeLength(shape)
  const distanceMeters = Math.round(trip.summary.length * 1_000)

  if (
    measuredLength < targetDistanceMeters * MIN_ROUTE_LENGTH_RATIO ||
    measuredLength > targetDistanceMeters * MAX_ROUTE_LENGTH_RATIO
  ) {
    return null
  }

  if (
    distanceMeters < targetDistanceMeters * MIN_ROUTE_LENGTH_RATIO ||
    distanceMeters > targetDistanceMeters * MAX_ROUTE_LENGTH_RATIO
  ) {
    return null
  }

  if (seed.vias.some((via) => distanceToShape(via.point, shape) > allowedViaDistance)) {
    return null
  }

  const projected = projectShape(shape)
  // The area includes the segment closing the polygon. Include the same
  // segment in its perimeter, while keeping the routed distance unchanged.
  const loopiness = shapeLoopiness(shoelaceArea(projected), measuredLength + closure)
  const accuracy = distanceAccuracy(distanceMeters, targetDistanceMeters)
  const quality = analyseRoute(projected)

  const candidate: Candidate = {
    seed,
    shape,
    startOffsetMeters,
    measuredDistanceMeters: measuredLength,
    shapeAccuracy: distanceAccuracy(measuredLength, targetDistanceMeters),
    distanceMeters,
    durationSeconds: trip.summary.time,
    elevationGainMeters: elevationGain(leg.elevation),
    loopiness,
    accuracy,
    ...quality,
    score: 0,
  }

  candidate.score = scoreCandidate(candidate)
  return candidate
}
