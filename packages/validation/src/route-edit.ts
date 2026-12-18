import type { PathDraft, PathResult, Waypoint } from "./route"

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

export function estimatedSeconds(activity: RouteActivity, draft: PathDraft, result: PathResult) {
  // Valhalla's pedestrian time assumes walking. Use 6 min/km for runs and
  // 18 km/h for rides on geometry that has no cycling estimate.
  if (activity === "ride" && draft.profile === "bike") return result.duration
  return Math.round(result.distance * (activity === "run" ? 360 : 200) / 1000)
}

// Match the visible marker, independent of map zoom or device pixel density.
export const snapRadius = 18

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
