import type { PathDraft, PathResult } from "@repo/validation"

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
