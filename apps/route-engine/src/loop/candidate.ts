import type { RouteProfile } from "@repo/validation"
import {
  decodePolyline6,
  distanceBetween,
  distanceToShape,
  loopiness as shapeLoopiness,
  shapeLength,
  shoelaceArea,
  type GeoPoint,
} from "../geo/index.js"
import { route, ValhallaError } from "../valhalla/index.js"
import { canCall, remainingBudgetMs } from "./budget.js"
import {
  DEFAULT_ATTEMPT_TIMEOUT_MS,
  MAX_CLOSURE_METERS,
  MAX_ROUTE_LENGTH_RATIO,
  MIN_ATTEMPT_TIMEOUT_MS,
  MIN_ROUTE_LENGTH_RATIO,
} from "./config.js"
import { distanceAccuracy, elevationGain } from "./metrics.js"
import {
  analyseRoute,
  countRouteSelfIntersections,
  scoreCandidate,
} from "./quality.js"
import {
  allowedViaDistanceFor,
  buildLineRequest,
  buildLoopRequest,
} from "./request.js"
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

/**
 * Valhalla answers `400` when it cannot snap one of the requested points. That
 * is worth one retry with a much wider radius, because the usual cause is a
 * control point inside a building or a park, not a graph with no route.
 */
function isSnapFailure(error: unknown): boolean {
  return error instanceof ValhallaError && error.statusCode === 400
}

async function requestRoute(
  context: CandidateContext,
  seed: CandidateSeed,
  timeoutMs: number,
  relaxed: boolean
): Promise<RouteAttempt> {
  const { origin, profile, requestId, budget } = context

  budget.calls += 1
  const request =
    seed.kind === "line"
      ? buildLineRequest(seed, origin, profile, requestId, relaxed)
      : buildLoopRequest(seed, origin, profile, requestId, relaxed)
  const { trip } = await route(request, { requestId, timeoutMs })

  return {
    trip,
    allowedViaDistance: allowedViaDistanceFor(seed, relaxed),
  }
}

/** Mirrors a one-way shape back to the start. The turnaround point is not
 *  duplicated, so the route ends where it began. */
function outAndBackShape(oneWay: GeoPoint[]): GeoPoint[] {
  return [...oneWay, ...oneWay.slice(0, -1).reverse()]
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

  let timeoutMs = Math.min(
    DEFAULT_ATTEMPT_TIMEOUT_MS,
    remainingBudgetMs(budget)
  )
  if (timeoutMs < MIN_ATTEMPT_TIMEOUT_MS) return null

  let attempt: RouteAttempt
  try {
    attempt = await requestRoute(context, seed, timeoutMs, false)
  } catch (error) {
    if (!isSnapFailure(error) || !canCall(budget)) throw error

    timeoutMs = Math.min(DEFAULT_ATTEMPT_TIMEOUT_MS, remainingBudgetMs(budget))
    if (timeoutMs < MIN_ATTEMPT_TIMEOUT_MS) throw error
    attempt = await requestRoute(context, seed, timeoutMs, true)
  }

  const { trip, allowedViaDistance } = attempt
  const leg = trip.legs[0]
  if (!leg || typeof leg.shape !== "string") return null

  const oneWayShape = decodePolyline6(leg.shape)
  if (oneWayShape.length < 2) return null

  const isLine = seed.kind === "line"
  const shape = isLine ? outAndBackShape(oneWayShape) : oneWayShape
  const measuredLength = shapeLength(shape)

  const summaryLength = trip.summary.length * 1_000
  const oneWayDistance =
    summaryLength > 0 && Number.isFinite(summaryLength)
      ? summaryLength
      : shapeLength(oneWayShape)
  const distanceMeters = isLine ? oneWayDistance * 2 : oneWayDistance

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

  if (trip.summary.has_ferry) return null

  const viaDistances = seed.vias.map((via) =>
    distanceToShape(via.point, shape)
  )
  if (viaDistances.some((distance) => distance > allowedViaDistance)) {
    return null
  }

  if (
    distanceBetween(shape[0], shape[shape.length - 1]) >
    MAX_CLOSURE_METERS
  ) {
    return null
  }

  const loopiness = shapeLoopiness(shoelaceArea(shape), measuredLength)
  const accuracy = distanceAccuracy(distanceMeters, targetDistanceMeters)
  const quality = analyseRoute(shape)
  const oneWayGain = elevationGain(leg.elevation)

  // An out-and-back retraces its own road. Those overlapping legs are repeated
  // road, not crossings, so self-intersections are measured on the one-way
  // shape instead of the mirrored full shape.
  const selfIntersections = isLine
    ? countRouteSelfIntersections(oneWayShape)
    : quality.selfIntersections

  const candidate: Candidate = {
    seed,
    shape,
    distanceMeters,
    durationSeconds: isLine ? trip.summary.time * 2 : trip.summary.time,
    elevationGainMeters: isLine ? oneWayGain * 2 : oneWayGain,
    loopiness,
    accuracy,
    repeatedRoadMeters: quality.repeatedRoadMeters,
    repeatedRoadFraction: quality.repeatedRoadFraction,
    selfIntersections,
    sharpTurns: quality.sharpTurns,
    uTurns: quality.uTurns,
    score: 0,
  }

  candidate.score = scoreCandidate(candidate)
  return candidate
}
