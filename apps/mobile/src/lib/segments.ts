import { MAX_SEGMENT_METRES, MIN_SEGMENT_METRES, type SegmentTrack } from "@repo/types"
import { distanceToMeters, type DistanceUnit, metersToDistance } from "@repo/units"

// Extra precision keeps every whole metre selectable, even in miles.
export function segmentInput(metres: number, unit: DistanceUnit) {
  return String(metersToDistance(metres, unit, unit === "imperial" ? 4 : 3))
}

export function segmentMetres(value: string, unit: DistanceUnit) {
  const text = value.trim().replace(",", ".")
  if (!/^(?:\d+\.?\d{0,4}|\.\d{1,4})$/.test(text)) return null
  return distanceToMeters(Number(text), unit)
}

export type Range = { from: number, to: number }

export function segmentRange(track: SegmentTrack) {
  return { from: track.distances[0], to: track.distances[track.distances.length - 1] }
}

export function moveBoundary(bounds: Range, selection: Range, edge: "from" | "to", distance: number) {
  const { from, to } = selection
  const clamp = (min: number, max: number) => Math.min(max, Math.max(min, Math.round(distance)))
  return edge === "from"
    ? { from: clamp(Math.max(bounds.from, to - MAX_SEGMENT_METRES), to - MIN_SEGMENT_METRES), to }
    : { from, to: clamp(from + MIN_SEGMENT_METRES, Math.min(bounds.to, from + MAX_SEGMENT_METRES)) }
}

export function selectedTrace({ trace, distances }: SegmentTrack, { from, to }: Range) {
  const point = (distance: number) => {
    const index = distances.findIndex(m => m >= distance)
    if (index <= 0) return trace[0]
    const t = (distance - distances[index - 1]) / (distances[index] - distances[index - 1])
    const [x, y] = trace[index - 1]
    return [x + (trace[index][0] - x) * t, y + (trace[index][1] - y) * t] as [number, number]
  }
  return [point(from), ...trace.filter((_, i) => distances[i] > from && distances[i] < to), point(to)]
}
