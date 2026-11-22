import {
  analyseOverlap,
  analyseTurns,
  countSelfIntersections,
  projectShape,
  sampleShape,
  type GeoPoint,
} from "../geo/index.js"
import {
  COMPACTNESS_SCORE_TARGET,
  DUPLICATE_CELL_METERS,
  DUPLICATE_SIMILARITY,
  FALLBACK_MAX_DISTANCE_ERROR,
  FALLBACK_MAX_REPEATED_ROAD_FRACTION,
  FALLBACK_MAX_SELF_INTERSECTIONS,
  FALLBACK_MAX_U_TURNS_PER_10KM,
  FALLBACK_MIN_COMPACTNESS,
  FALLBACK_MIN_U_TURNS,
  INTERSECTION_CLOSURE_EXCLUSION_METERS,
  INTERSECTION_CLUSTER_METERS,
  INTERSECTION_GRID_METERS,
  INTERSECTION_TOUCH_ANGLE_DEGREES,
  INTERSECTION_TOUCH_METERS,
  INTERSECTION_TOUCH_SEPARATION_METERS,
  LINE_MAX_LOOPINESS,
  LINE_MIN_REPEATED_ROAD_FRACTION,
  MAX_DISTANCE_ERROR,
  MAX_REPEATED_ROAD_FRACTION,
  MAX_SELF_INTERSECTIONS,
  MAX_SHARP_TURNS_PER_10KM,
  MAX_U_TURNS_PER_10KM,
  MIN_COMPACTNESS,
  MIN_SHARP_TURNS,
  MIN_U_TURNS,
  OVERLAP_MAX_ANGLE_DEGREES,
  OVERLAP_MIN_SEPARATION_METERS,
  OVERLAP_PROXIMITY_METERS,
  OVERLAP_SAMPLE_STEP_METERS,
  SHARP_TURN_DEGREES,
  TURN_COOLDOWN_METERS,
  TURN_LOOKAHEADS_METERS,
  TURN_SAMPLE_STEP_METERS,
  U_TURN_DEGREES,
} from "./config.js"
import type { Candidate, RouteQuality } from "./types.js"

export type RejectionCode =
  | "distance"
  | "overlap"
  | "self_intersection"
  | "compactness"
  | "turns"

function clamp01(value: number): number {
  return Math.max(0, Math.min(1, value))
}

function per10Km(count: number, distanceMeters: number): number {
  return count / Math.max(0.1, distanceMeters / 10_000)
}

/**
 * A per-10-km rate alone rejects every 1 km route with a single U-turn. Allow
 * a small absolute count first, then apply the rate to longer routes.
 */
function exceedsTurnLimit(
  count: number,
  distanceMeters: number,
  limitPer10Km: number,
  minCount: number
): boolean {
  return count > minCount && per10Km(count, distanceMeters) > limitPer10Km
}

/** Self-crossings for a shape that is not necessarily closed. */
export function countRouteSelfIntersections(shape: GeoPoint[]): number {
  return countSelfIntersections(projectShape(shape), {
    cellSize: INTERSECTION_GRID_METERS,
    touchMeters: INTERSECTION_TOUCH_METERS,
    minTouchAngleDegrees: INTERSECTION_TOUCH_ANGLE_DEGREES,
    minTouchSeparationMeters: INTERSECTION_TOUCH_SEPARATION_METERS,
    clusterMeters: INTERSECTION_CLUSTER_METERS,
    closureExclusionMeters: INTERSECTION_CLOSURE_EXCLUSION_METERS,
  })
}

/** Every shape metric that needs no extra routing call. */
export function analyseRoute(shape: GeoPoint[]): RouteQuality {
  const projected = projectShape(shape)

  const overlap = analyseOverlap(projected, {
    stepMeters: OVERLAP_SAMPLE_STEP_METERS,
    proximityMeters: OVERLAP_PROXIMITY_METERS,
    minSeparationMeters: OVERLAP_MIN_SEPARATION_METERS,
    maxAngleDegrees: OVERLAP_MAX_ANGLE_DEGREES,
  })

  const turns = analyseTurns(projected, {
    stepMeters: TURN_SAMPLE_STEP_METERS,
    lookaheadsMeters: TURN_LOOKAHEADS_METERS,
    sharpTurnDegrees: SHARP_TURN_DEGREES,
    uTurnDegrees: U_TURN_DEGREES,
    cooldownMeters: TURN_COOLDOWN_METERS,
  })

  return {
    repeatedRoadMeters: overlap.repeatedMeters,
    repeatedRoadFraction: overlap.repeatedFraction,
    selfIntersections: countSelfIntersections(projected, {
      cellSize: INTERSECTION_GRID_METERS,
      touchMeters: INTERSECTION_TOUCH_METERS,
      minTouchAngleDegrees: INTERSECTION_TOUCH_ANGLE_DEGREES,
      minTouchSeparationMeters: INTERSECTION_TOUCH_SEPARATION_METERS,
      clusterMeters: INTERSECTION_CLUSTER_METERS,
      closureExclusionMeters: INTERSECTION_CLOSURE_EXCLUSION_METERS,
    }),
    sharpTurns: turns.sharpTurns,
    uTurns: turns.uTurns,
  }
}

/**
 * The gates every returned loop must clear. Distance error is included here
 * even when a candidate is otherwise clean: a beautiful loop 30% off target is
 * still the wrong loop.
 */
export function rejectionCodes(candidate: Candidate): RejectionCode[] {
  const codes: RejectionCode[] = []

  if (candidate.accuracy > MAX_DISTANCE_ERROR) codes.push("distance")
  if (candidate.repeatedRoadFraction > MAX_REPEATED_ROAD_FRACTION) {
    codes.push("overlap")
  }
  if (candidate.selfIntersections > MAX_SELF_INTERSECTIONS) {
    codes.push("self_intersection")
  }
  if (candidate.loopiness < MIN_COMPACTNESS) codes.push("compactness")

  if (
    exceedsTurnLimit(
      candidate.uTurns,
      candidate.distanceMeters,
      MAX_U_TURNS_PER_10KM,
      MIN_U_TURNS
    ) ||
    exceedsTurnLimit(
      candidate.sharpTurns,
      candidate.distanceMeters,
      MAX_SHARP_TURNS_PER_10KM,
      MIN_SHARP_TURNS
    )
  ) {
    codes.push("turns")
  }

  return codes
}

/**
 * Lower is better. Distance and overlap carry most of the weight because they
 * are the two failures a rider notices immediately; compactness and turns
 * separate loops that are otherwise close.
 */
export function scoreCandidate(candidate: Candidate): number {
  const distance = clamp01(candidate.accuracy / MAX_DISTANCE_ERROR)
  const overlap = clamp01(
    candidate.repeatedRoadFraction / MAX_REPEATED_ROAD_FRACTION
  )
  const intersections = clamp01(
    candidate.selfIntersections / (MAX_SELF_INTERSECTIONS + 1)
  )
  const compactness =
    1 - clamp01(candidate.loopiness / COMPACTNESS_SCORE_TARGET)
  const uTurns = clamp01(
    per10Km(candidate.uTurns, candidate.distanceMeters) /
      MAX_U_TURNS_PER_10KM
  )
  const sharpTurns = clamp01(
    per10Km(candidate.sharpTurns, candidate.distanceMeters) /
      MAX_SHARP_TURNS_PER_10KM
  )

  return (
    0.34 * distance +
    0.3 * overlap +
    0.14 * intersections +
    0.12 * compactness +
    0.06 * uTurns +
    0.04 * sharpTurns
  )
}

/**
 * True when the shape is an out-and-back rather than a loop. The metrics
 * decide this, not the seed: a line seed is allowed to route into a loop and
 * is then ranked as a loop.
 */
export function isLineRoute(candidate: Candidate): boolean {
  return (
    candidate.loopiness <= LINE_MAX_LOOPINESS ||
    candidate.repeatedRoadFraction >= LINE_MIN_REPEATED_ROAD_FRACTION
  )
}

/**
 * An imperfect loop that is still worth showing before falling back to an
 * out-and-back. This is the same bar the old single fallback used, but it now
 * fills one tier of a three-route response instead of gating the whole reply.
 */
export function isUsableRoute(candidate: Candidate): boolean {
  return (
    candidate.accuracy <= FALLBACK_MAX_DISTANCE_ERROR &&
    candidate.repeatedRoadFraction <=
      FALLBACK_MAX_REPEATED_ROAD_FRACTION &&
    candidate.loopiness >= FALLBACK_MIN_COMPACTNESS &&
    candidate.selfIntersections <= FALLBACK_MAX_SELF_INTERSECTIONS &&
    !exceedsTurnLimit(
      candidate.uTurns,
      candidate.distanceMeters,
      FALLBACK_MAX_U_TURNS_PER_10KM,
      FALLBACK_MIN_U_TURNS
    )
  )
}

function cellKey(x: number, y: number): string {
  return `${x},${y}`
}

function coverage(
  samples: ReturnType<typeof sampleShape>,
  cells: Set<string>
): number {
  if (samples.length === 0) return 0

  let hits = 0
  for (const sample of samples) {
    const cellX = Math.floor(sample.x / DUPLICATE_CELL_METERS)
    const cellY = Math.floor(sample.y / DUPLICATE_CELL_METERS)
    let found = false

    for (let offsetX = -1; offsetX <= 1 && !found; offsetX++) {
      for (let offsetY = -1; offsetY <= 1; offsetY++) {
        if (cells.has(cellKey(cellX + offsetX, cellY + offsetY))) {
          found = true
          break
        }
      }
    }

    if (found) hits++
  }

  return hits / samples.length
}

/**
 * Fraction of the shorter route that lies on the same ground as the other.
 * Used to stop three near-identical loops from filling the response.
 */
export function shapeSimilarity(a: GeoPoint[], b: GeoPoint[]): number {
  const samplesA = sampleShape(
    projectShape(a),
    DUPLICATE_CELL_METERS
  )
  const samplesB = sampleShape(
    projectShape(b),
    DUPLICATE_CELL_METERS
  )
  if (samplesA.length === 0 || samplesB.length === 0) return 0

  const cellsA = new Set(
    samplesA.map((sample) =>
      cellKey(
        Math.floor(sample.x / DUPLICATE_CELL_METERS),
        Math.floor(sample.y / DUPLICATE_CELL_METERS)
      )
    )
  )
  const cellsB = new Set(
    samplesB.map((sample) =>
      cellKey(
        Math.floor(sample.x / DUPLICATE_CELL_METERS),
        Math.floor(sample.y / DUPLICATE_CELL_METERS)
      )
    )
  )

  return Math.min(coverage(samplesA, cellsB), coverage(samplesB, cellsA))
}

export function routesLookAlike(a: Candidate, b: Candidate): boolean {
  const shorter = Math.min(a.distanceMeters, b.distanceMeters)
  if (shorter <= 0) return false

  if (
    Math.abs(a.distanceMeters - b.distanceMeters) / shorter > 0.06
  ) {
    return false
  }

  return shapeSimilarity(a.shape, b.shape) >= DUPLICATE_SIMILARITY
}
