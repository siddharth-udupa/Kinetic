import { MAX_NEARBY_METRES, type NearbyPoints, type PathDraft } from "@repo/validation"
import { distanceBetween } from "../geo/point.js"
import { locate } from "../valhalla/locate.js"
import type { CallOptions, ValhallaLocation, ValhallaRouteRequest } from "../valhalla/types.js"

export const SNAP_METRES = 30

/** Suggest an edit only for points that have no road within the normal snap limit. */
export async function findNearby(
  { points, closed, profile }: PathDraft,
  costing: Pick<ValhallaRouteRequest, "costing" | "costing_options">,
  options: CallOptions
): Promise<NearbyPoints | { error: string }> {
  // Check the original pins and alternatives in one batch (up to 40 locations).
  // Include short service roads in the search, but never suggest moving onto a motorway.
  const original = points.map(({ lat, lng }) => ({ lat, lon: lng, radius: SNAP_METRES, search_cutoff: SNAP_METRES }))
  const alternatives = original.map<ValhallaLocation>(p => ({
    ...p, radius: MAX_NEARBY_METRES, search_cutoff: MAX_NEARBY_METRES,
    minimum_reachability: 0, search_filter: { max_road_class: "trunk" },
  }))
  const roads = await locate({ ...costing, locations: [...original, ...alternatives] }, options)
  const nearby: NearbyPoints["nearby"] = []
  let maxMove = 0
  const positions = points.map((p, i) => roads[i].find(point => distanceBetween(p, point) <= SNAP_METRES))
  for (const [i, pin] of points.entries()) {
    if (positions[i]) continue
    const edges = roads[points.length + i]
      .map(point => ({ point, distance: distanceBetween(point, pin) }))
      .filter(edge => edge.distance > 0 && edge.distance <= MAX_NEARBY_METRES)
      .sort((a, b) => a.distance - b.distance)
    if (!edges.length) {
      const access = profile === "bike" ? "cycling" : "pedestrian"
      return { error: `No mapped ${access} access near point ${i + 1}. Move it to another road.` }
    }
    // Two motorway pins can both project onto the same service-road entrance.
    // Leave already accessible neighbours in place and keep the closing leg distinct.
    const previous = closed && i === 0 ? positions.at(-1) : positions[i - 1]
    const next = closed && i === points.length - 1 ? positions[0] : positions[i + 1]
    const choice = edges.find(({ point }) =>
      (!previous || distanceBetween(point, previous) >= 1) &&
      (!next || distanceBetween(point, next) >= 1))
    if (!choice) return { error: `Point ${i + 1} overlaps another pin on the nearest road. Move it farther along the road.` }
    positions[i] = choice.point
    nearby.push({ index: i, ...choice.point })
    maxMove = Math.max(maxMove, Math.ceil(choice.distance))
  }
  if (!nearby.length) return { error: "Couldn't match the pins to roads. Move a pin and try again." }
  return { nearby, maxMove }
}
