import type { RouteProfile } from "@repo/validation"
import type { GeoPoint } from "../geo/index.js"
import type { Costing, ValhallaLocation, ValhallaRouteRequest } from "../valhalla/index.js"
import {
  MAX_RETRY_VIA_DISTANCE_METERS,
  MAX_VIA_DISTANCE_METERS,
  ORIGIN_RADIUS_METERS,
  ORIGIN_SEARCH_CUTOFF_METERS,
  SEARCH_CUTOFF_MAX_METERS,
  SEARCH_CUTOFF_MIN_METERS,
  SEARCH_CUTOFF_RATIO,
  THROUGH_RADIUS_MAX_METERS,
  THROUGH_RADIUS_MIN_METERS,
  THROUGH_RADIUS_RATIO,
  THROUGH_RETRY_RADIUS_METERS,
  THROUGH_RETRY_SEARCH_CUTOFF_METERS,
} from "./config.js"
import type { CandidateSeed } from "./types.js"

function profileCosting(profile: RouteProfile): Costing {
  return profile === "bike" ? "bicycle" : "pedestrian"
}

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value))
}

/** Snap radius for a via. Proportional to the loop so a small loop does not
 *  get a control point thrown hundreds of metres onto another road. */
export function throughRadiusFor(
  seed: CandidateSeed,
  relaxed = false
): number {
  if (relaxed) return THROUGH_RETRY_RADIUS_METERS

  return Math.round(
    clamp(
      seed.radiusMeters * THROUGH_RADIUS_RATIO,
      THROUGH_RADIUS_MIN_METERS,
      THROUGH_RADIUS_MAX_METERS
    )
  )
}

export function searchCutoffFor(
  seed: CandidateSeed,
  relaxed = false
): number {
  if (relaxed) return THROUGH_RETRY_SEARCH_CUTOFF_METERS

  return Math.round(
    clamp(
      throughRadiusFor(seed) * SEARCH_CUTOFF_RATIO,
      SEARCH_CUTOFF_MIN_METERS,
      SEARCH_CUTOFF_MAX_METERS
    )
  )
}

/** How far a via may end up from where it was requested before the route is
 *  rejected as having snapped to an unrelated road. */
export function allowedViaDistanceFor(
  seed: CandidateSeed,
  relaxed = false
): number {
  if (relaxed) return MAX_RETRY_VIA_DISTANCE_METERS

  return Math.max(MAX_VIA_DISTANCE_METERS, throughRadiusFor(seed) + 30)
}

/**
 * The start is snapped with a wide radius so a user inside a building or a
 * gated complex still gets a loop that begins on the nearest road. The cutoff
 * stays at Valhalla's default so a genuinely remote start is not rejected.
 */
function originLocation(origin: GeoPoint): ValhallaLocation {
  return {
    lat: origin.lat,
    lon: origin.lng,
    radius: ORIGIN_RADIUS_METERS,
    search_cutoff: ORIGIN_SEARCH_CUTOFF_METERS,
  }
}

export function buildLoopRequest(
  seed: CandidateSeed,
  origin: GeoPoint,
  profile: RouteProfile,
  id: string,
  relaxed = false
): ValhallaRouteRequest {
  const radius = throughRadiusFor(seed, relaxed)
  const searchCutoff = searchCutoffFor(seed, relaxed)

  return {
    locations: [
      originLocation(origin),
      ...seed.vias.map((via) => ({
        lat: via.point.lat,
        lon: via.point.lng,
        type: "through" as const,
        radius,
        search_cutoff: searchCutoff,
      })),
      originLocation(origin),
    ],
    costing: profileCosting(profile),
    units: "kilometers",
    directions_type: "none",
    elevation_interval: 30,
    id,
  }
}

/** A one-way request to the turnaround point. The caller mirrors the result
 *  back to the start, which guarantees the return uses the same road. */
export function buildLineRequest(
  seed: CandidateSeed,
  origin: GeoPoint,
  profile: RouteProfile,
  id: string,
  relaxed = false
): ValhallaRouteRequest {
  const via = seed.vias[0]
  const radius = throughRadiusFor(seed, relaxed)
  const searchCutoff = searchCutoffFor(seed, relaxed)

  return {
    locations: [
      originLocation(origin),
      {
        lat: via.point.lat,
        lon: via.point.lng,
        radius,
        search_cutoff: searchCutoff,
      },
    ],
    costing: profileCosting(profile),
    units: "kilometers",
    directions_type: "none",
    elevation_interval: 30,
    id,
  }
}
