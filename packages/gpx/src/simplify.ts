import type { RawTrackpoint } from "./parser"

function perpendicularDistance(
  p: { lat: number; lng: number },
  a: { lat: number; lng: number },
  b: { lat: number; lng: number }
): number {
  const dx = b.lng - a.lng
  const dy = b.lat - a.lat
  const lineLenSq = dx * dx + dy * dy

  if (lineLenSq === 0) {
    // Degenerate segment: return the distance to a and skip the division.
    const ex = p.lng - a.lng
    const ey = p.lat - a.lat
    return Math.sqrt(ex * ex + ey * ey)
  }

  // Projection onto the line, clamped to the segment.
  const t = Math.max(0, Math.min(1, ((p.lng - a.lng) * dx + (p.lat - a.lat) * dy) / lineLenSq))
  const closestLng = a.lng + t * dx
  const closestLat = a.lat + t * dy
  const ex = p.lng - closestLng
  const ey = p.lat - closestLat

  return Math.sqrt(ex * ex + ey * ey)
}


/**
 * Douglas-Peucker simplification. Epsilon is in degrees: 0.0001 ≈ 10m for previews,
 * 0.001 ≈ 100m for thumbnails, 0.00001 keeps every point.
 *
 * Iterative (explicit stack) rather than recursive: a GPX with tens of
 * thousands of almost-collinear points used to overflow the call stack.
 */
export function douglasPeucker<T extends Pick<RawTrackpoint, "lat" | "lng">>(
  points: T[],
  epsilon: number = 0.0001
): T[] {
  if (points.length <= 2) return points

  const keep = new Uint8Array(points.length)
  keep[0] = 1
  keep[points.length - 1] = 1

  // Each frame is an inclusive [start, end] range. Keeping a bitmap instead of
  // concatenating slices also preserves the original point order without the
  // duplicate-at-the-split that the recursive version had to strip.
  const pending: [number, number][] = [[0, points.length - 1]]
  while (pending.length > 0) {
    const frame = pending.pop()
    if (frame === undefined) break
    const [start, end] = frame
    if (end - start < 2) continue

    const a = points[start]
    const b = points[end]
    let maxDist = 0
    let maxIndex = -1

    for (let i = start + 1; i < end; i++) {
      const dist = perpendicularDistance(points[i], a, b)
      if (dist > maxDist) {
        maxDist = dist
        maxIndex = i
      }
    }

    if (maxDist > epsilon && maxIndex > 0) {
      keep[maxIndex] = 1
      pending.push([start, maxIndex], [maxIndex, end])
    }
  }

  const result: T[] = []
  for (let i = 0; i < points.length; i++) {
    if (keep[i]) result.push(points[i])
  }
  return result
}