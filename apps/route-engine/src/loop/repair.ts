import { bearingBetween, destination, distanceBetween, projectShape, type GeoPoint } from "../geo/index.js"
import { MAX_DISTANCE_ERROR, MAX_REFINE_DISTANCE_ERROR } from "./config.js"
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

/** The trimmed path supplies on-road vias only. Valhalla must route and
 * measure a new legal trip for the requested profile before it can be used. */
export function repairSeed(candidate: Candidate, target: number): CandidateSeed | null {
  const { shape, seed } = candidate
  const path = eraseExcursions(shape, target)
  if (path.length < 4) return null

  const { length, cumulative } = projectShape(path)
  if (length < target * (1 - MAX_DISTANCE_ERROR) || length > target * (1 + MAX_REFINE_DISTANCE_ERROR)) {
    return null
  }

  const vias: CandidateSeed["vias"] = []
  let edge = 0
  // Quarter points keep the reroute near the circuit while giving the router
  // room to choose legal approaches to junctions and one-way streets.
  for (const fraction of [0.25, 0.5, 0.75]) {
    const distance = length * fraction
    while (cumulative[edge + 1] <= distance) edge++
    const point = destination(
      path[edge],
      bearingBetween(path[edge], path[edge + 1]),
      distance - cumulative[edge]
    )
    vias.push({
      point,
      bearing: bearingBetween(seed.origin, point),
      radiusMeters: distanceBetween(seed.origin, point),
    })
  }
  return { ...seed, id: `${seed.id}~repair`, vias }
}
