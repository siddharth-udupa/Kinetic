import type { ActivityPoint } from "@repo/types"

/**
 * GPS altitude wanders by a metre or two even on flat ground, and adding every
 * positive wobble turns a park run into an alpine stage. Only move the reference
 * once we have climbed or dropped past the noise floor, then bank the whole
 * move. Same threshold the GPX importer uses, so a live elevation matches the
 * one the activity screen shows after saving.
 */
const ELEVATION_NOISE_THRESHOLD_METERS = 2

export function computeElevationGainMeters(points: ActivityPoint[]): number {
  if (points.length < 2) return 0

  let reference: number | null = null
  let gain = 0

  for (const point of points) {
    if (point.pausedDurationMs !== undefined) reference = null
    const altitude = point.altitude
    if (altitude == null || !Number.isFinite(altitude)) continue

    if (reference == null) {
      reference = altitude
      continue
    }

    const delta = altitude - reference
    if (delta > ELEVATION_NOISE_THRESHOLD_METERS) {
      gain += delta
      reference = altitude
    } else if (delta < -ELEVATION_NOISE_THRESHOLD_METERS) {
      reference = altitude
    }
  }

  return gain
}

// Warn about street-scale uncertainty before the storage filter rejects a fix.
// A missing accuracy estimate is not evidence of a precise lock.
export function gpsSignal(point: Pick<ActivityPoint, "accuracy" | "timestamp"> | null, now: number): "acquiring" | "acquired" | "weak" {
  if (!point) return "acquiring"
  if (now - point.timestamp > 30_000) return "weak"
  return point.accuracy !== null && point.accuracy >= 0 && point.accuracy <= 35 ? "acquired" : "weak"
}

/** Start a new line after a pause. GeoJSON lines need at least two fixes. */
export function recordingSegments(points: Pick<ActivityPoint, "latitude" | "longitude" | "pausedDurationMs">[]) {
  const segments: [number, number][][] = []
  let line: [number, number][] = []
  for (const point of points) {
    if (point.pausedDurationMs !== undefined) line = []
    line.push([point.longitude, point.latitude])
    if (line.length === 2) segments.push(line)
  }
  return segments
}
