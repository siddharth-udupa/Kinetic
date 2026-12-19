import type { NearbyPoints, PathDraft, PathResult, Waypoint } from "./route"

export type RouteActivity = "ride" | "run"

export function activityFor(draft: PathDraft): RouteActivity {
  return draft.profile === "foot" ? "run" : "ride"
}

// Only geometry edits adopt the selected activity. Keeping the original draft
// on a dropdown change also keeps pending previews and undo cache entries valid.
export function forActivity(draft: PathDraft, activity: RouteActivity): PathDraft {
  if (activityFor(draft) === activity) return draft
  return { ...draft, profile: activity === "run" ? "foot" : "bike" }
}

// Apply all proposed moves as a single undoable edit, preserving untouched pins and IDs.
export function applyNearby(draft: PathDraft, { nearby }: NearbyPoints): PathDraft {
  const points = [...draft.points]
  for (const { index, lat, lng } of nearby) points[index] = { ...points[index], lat, lng }
  return { ...draft, points }
}

export function nearbyPrompt(draft: PathDraft, { nearby, maxMove }: NearbyPoints, imperial: boolean) {
  const access = draft.profile === "bike" ? "cycling" : "pedestrian"
  const index = nearby[0].index
  const pin = index === 0 ? "the start" : !draft.closed && index === draft.points.length - 1
    ? "the finish" : `point ${index + 1}`
  const target = nearby.length === 1 ? pin : `${nearby.length} pins`
  const distance = imperial ? `${Math.ceil(maxMove / 0.3048)} ft` : `${maxMove} m`
  return `No mapped ${access} access. Move ${target} up to ${distance} to a nearby road?`
}

export function estimatedSeconds(activity: RouteActivity, draft: PathDraft, result: PathResult) {
  // Valhalla's pedestrian time assumes walking. Use 6 min/km for runs and
  // 18 km/h for rides on geometry that has no cycling estimate.
  if (activity === "ride" && draft.profile === "bike") return result.duration
  return Math.round(result.distance * (activity === "run" ? 360 : 200) / 1000)
}

// Match the visible marker, independent of map zoom or device pixel density.
export const snapRadius = 18

function samePosition(a: Waypoint, b: Waypoint) {
  return a.lat === b.lat && a.lng === b.lng
}

// A closed route spends one stop on the implicit trip back to its start.
// A single joined pin is a valid local edit until the finish is pulled free.
export function routeEditError({ points, closed }: { points: Waypoint[], closed: boolean }) {
  if (points.length + Number(closed) > 20) return "Limit reached. Remove a point first."
  if (points.length < 2) return
  const legs = closed ? points.length : points.length - 1
  for (let i = 0; i < legs; i++) {
    if (samePosition(points[i], points[(i + 1) % points.length])) return "Choose a different position."
  }
}

// A leg can be hit multiple times across tiles, line layers and direction arrows.
export function hitLegs(ids: unknown[], count: number) {
  const hits = new Set(ids)
  const legs: number[] = []
  for (let i = 0; i < count; i++) {
    if (hits.has(i) || hits.has(String(i))) legs.push(i)
  }
  return legs
}

export function toggleReturn(draft: PathDraft): PathDraft {
  const { points, closed } = draft
  // An explicitly placed return already supplies the last leg.
  const returned = !closed && points.length > 2 && samePosition(points[0], points[points.length - 1])
  return { ...draft, closed: !closed, points: returned ? points.slice(0, -1) : points }
}

export function movePoint(draft: PathDraft, index: number, target: Waypoint, overlaps: boolean, newId: () => string): PathDraft {
  const { points, closed } = draft
  const last = points.length - 1
  const { lat, lng } = target

  // A closed route has an implicit final stop. Materialize it when pulled away.
  if (closed && index === 0) {
    if (overlaps) return draft
    return { ...draft, closed: false, points: [...points, { id: newId(), lat, lng }] }
  }

  if (!closed && last > 0 && (index === 0 || index === last) && overlaps) {
    // Keep the stationary endpoint and every intermediate point in travel order.
    // A one-point closure stays local until the finish is pulled away.
    const start = points[index === 0 ? last : 0]
    return { ...draft, closed: true, points: [start, ...points.slice(1, last)] }
  }

  return { ...draft, points: points.map((p, i) => i === index ? { ...p, lat, lng } : p) }
}
