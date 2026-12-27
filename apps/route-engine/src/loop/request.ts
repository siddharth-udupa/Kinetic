import type { RouteProfile } from "@repo/validation"
import type { Costing, ValhallaLocation, ValhallaRouteRequest } from "../valhalla/index.js"
import {
  ORIGIN_RADIUS_METERS,
  ORIGIN_SEARCH_CUTOFF_METERS,
  THROUGH_RADIUS_METERS,
  THROUGH_RETRY_RADIUS_METERS,
  THROUGH_RETRY_SEARCH_CUTOFF_METERS,
  THROUGH_SEARCH_CUTOFF_METERS,
} from "./config.js"
import type { CandidateSeed } from "./types.js"

function profileCosting(profile: RouteProfile): Costing {
  return profile === "bike" ? "bicycle" : "pedestrian"
}

function originLocation({ origin, atJunction }: CandidateSeed): ValhallaLocation {
  return {
    lat: origin.lat,
    lon: origin.lng,
    radius: atJunction ? 1 : ORIGIN_RADIUS_METERS,
    search_cutoff: atJunction ? 2 : ORIGIN_SEARCH_CUTOFF_METERS,
  }
}

export function buildCandidateRequest(
  seed: CandidateSeed,
  profile: RouteProfile,
  id: string,
  relaxed = false
): ValhallaRouteRequest {
  const radius = relaxed ? THROUGH_RETRY_RADIUS_METERS : THROUGH_RADIUS_METERS
  const searchCutoff = relaxed ? THROUGH_RETRY_SEARCH_CUTOFF_METERS : THROUGH_SEARCH_CUTOFF_METERS

  return {
    locations: [
      originLocation(seed),
      ...seed.vias.map<ValhallaLocation>((via) => ({
        lat: via.point.lat,
        lon: via.point.lng,
        type: "through",
        radius,
        search_cutoff: searchCutoff,
      })),
      originLocation(seed),
    ],
    costing: profileCosting(profile),
    units: "kilometers",
    directions_type: "none",
    elevation_interval: 30,
    id,
  }
}
