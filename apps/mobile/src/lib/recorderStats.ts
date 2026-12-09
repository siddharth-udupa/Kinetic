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
