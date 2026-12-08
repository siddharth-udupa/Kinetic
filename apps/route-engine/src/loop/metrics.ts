import { ELEVATION_NOISE_THRESHOLD } from "./config.js"

/**
 * The same 2 m dead band as `@repo/gpx`'s `computeElevation`, so a generated
 * route and the same track recorded as an activity report the same climb.
 */
export function elevationGain(...legs: (number[] | undefined)[]): number {
  let gain = 0
  for (const elevation of legs) {
    if (!elevation) continue
    for (let index = 1; index < elevation.length; index++) {
      const difference = elevation[index] - elevation[index - 1]
      if (difference > ELEVATION_NOISE_THRESHOLD) gain += difference
    }
  }

  return Math.round(gain)
}

export function distanceAccuracy(
  distanceMeters: number,
  targetDistanceMeters: number
): number {
  return Math.abs(distanceMeters - targetDistanceMeters) / targetDistanceMeters
}
