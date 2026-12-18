import type { PathDraft, Waypoint } from "@repo/validation"

// Match the visible marker, independent of map zoom or device pixel density.
export const snapRadius = 18

export function movePoint(draft: PathDraft, index: number, target: Waypoint, overlaps: boolean): PathDraft {
  const { points, closed } = draft
  const last = points.length - 1
  const { lat, lng } = target

  // A closed route has an implicit final stop. Materialize it when pulled away.
  if (closed && index === 0) {
    if (overlaps) return draft
    return { ...draft, closed: false, points: [...points, { id: crypto.randomUUID(), lat, lng }] }
  }

  if (!closed && last > 0 && (index === 0 || index === last) && overlaps) {
    // Keep the stationary endpoint and every intermediate point in travel order.
    // A one-point closure stays local until the finish is pulled away.
    const start = points[index === 0 ? last : 0]
    return { ...draft, closed: true, points: [start, ...points.slice(1, last)] }
  }

  return { ...draft, points: points.map((p, i) => i === index ? { ...p, lat, lng } : p) }
}
