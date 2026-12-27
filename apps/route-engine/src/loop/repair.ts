import { bearingBetween, destination, distanceBetween, projectShape, type GeoPoint } from "../geo/index.js"
import {
  ALTERNATIVE_START_DISTANCE_MAX_METERS,
  MAX_DISTANCE_ERROR,
  MAX_REFINE_DISTANCE_ERROR,
} from "./config.js"
import type { Candidate, CandidateSeed } from "./types.js"

/**
 * A through-point snapped down a side street often sends Valhalla back through
 * the same junction. Unwind those excursions at exact polyline6 vertices. The
 * final visit to the origin is the intended closure and must survive.
 */
function eraseExcursions(shape: GeoPoint[], target: number): GeoPoint[] {
  const { cumulative } = projectShape(shape)
  const nextVisit = new Map<string, number>()
  const next = new Map<number, number>()
  for (let i = shape.length - 2; i >= 0; i--) {
    const key = `${shape[i].lat},${shape[i].lng}`
    const later = nextVisit.get(key)
    // Keep the main circuit when a start and finish share an approach road.
    if (later !== undefined && cumulative[later] - cumulative[i] <= target / 3) {
      next.set(i, later)
    }
    nextVisit.set(key, i)
  }

  const path: GeoPoint[] = []
  let index = 0
  while (index < shape.length - 1) {
    const later = next.get(index)
    if (later !== undefined) {
      index = later
    } else {
      path.push(shape[index++])
    }
  }
  path.push(shape[shape.length - 1])
  return path
}

/** If the only way out is also the way back, try the junction where the
 * two directions diverge. Never turn a pure out-and-back into a circuit. */
function withoutSharedApproach(path: GeoPoint[], origin: GeoPoint): GeoPoint[] {
  let first = 0
  let last = path.length - 1
  while (last - first > 2) {
    const out = path[first + 1]
    const back = path[last - 1]
    if (out.lat !== back.lat || out.lng !== back.lng) break
    first++
    last--
  }
  if (!first || distanceBetween(origin, path[first]) > ALTERNATIVE_START_DISTANCE_MAX_METERS) {
    return []
  }
  return path.slice(first, last + 1)
}

/** The trimmed path supplies on-road vias only. Valhalla must route and
 * measure a new legal trip for the requested profile before it can be used. */
export function repairSeed(
  candidate: Candidate,
  target: number,
  start: "origin" | "junction" = "origin"
): CandidateSeed | null {
  const { shape, seed } = candidate
  const trimmed = eraseExcursions(shape, target)
  const path = start === "junction" ? withoutSharedApproach(trimmed, seed.origin) : trimmed
  if (path.length < 4) return null
  const origin = start === "junction" ? path[0] : seed.origin

  const { length, cumulative } = projectShape(path)
  if (length < target * (1 - MAX_DISTANCE_ERROR) || length > target * (1 + MAX_REFINE_DISTANCE_ERROR)) {
    return null
  }

  const vias: CandidateSeed["vias"] = []
  let edge = 0
  // A long circuit can lose kilometres to shortcuts when its start moves.
  // Anchor the eighths as well as the quarters on those reroutes.
  const sections = start === "junction" && length > 20_000 ? 8 : 4
  for (let i = 1; i < sections; i++) {
    const distance = length * i / sections
    while (cumulative[edge + 1] <= distance) edge++
    const point = destination(
      path[edge],
      bearingBetween(path[edge], path[edge + 1]),
      distance - cumulative[edge]
    )
    vias.push({
      point,
      bearing: bearingBetween(origin, point),
      radiusMeters: distanceBetween(origin, point),
    })
  }
  const suffix = start === "junction" ? "junction" : "repair"
  return { ...seed, id: `${seed.id}~${suffix}`, origin, atJunction: start === "junction", vias }
}
