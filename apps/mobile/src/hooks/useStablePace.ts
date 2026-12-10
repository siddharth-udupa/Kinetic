import { useEffect, useRef, useState } from "react"
import type { PaceUnit } from "@repo/units"

/**
 * Average pace is volatile while recording: the clock ticks every second and
 * the GPS distance jumps whenever a fix lands, so recomputing on every render
 * makes the number flicker. Sample it on a slower cadence and hold the last
 * value in between.
 */
const SAMPLE_INTERVAL_MS = 3000

/**
 * Anything slower than this is standing still or a bad fix, not a pace worth
 * showing. The average keeps being computed underneath, so the number comes
 * back as soon as the pace recovers.
 */
const SLOWEST_DISPLAYED_PACE_MIN_PER_KM = 18
const KM_PER_MILE = 1.609344

/** Shown until a usable average exists, and whenever the pace is too slow. */
export const PACE_PLACEHOLDER = "-:--"

/** Format an average pace, or the placeholder when it is too slow to trust. */
export function paceForDisplay(
  elapsedSeconds: number,
  distanceMeters: number,
  unit: PaceUnit,
): string {
  if (distanceMeters <= 0) return PACE_PLACEHOLDER

  const secondsPerKm = elapsedSeconds * 1000 / distanceMeters
  if (!Number.isFinite(secondsPerKm) || secondsPerKm <= 0 ||
      secondsPerKm > SLOWEST_DISPLAYED_PACE_MIN_PER_KM * 60) return PACE_PLACEHOLDER

  const totalSeconds = Math.round(secondsPerKm * (unit === "min/mi" ? KM_PER_MILE : 1))
  const mins = Math.floor(totalSeconds / 60)
  const secs = totalSeconds % 60
  return `${mins}:${secs.toString().padStart(2, "0")}`
}

/**
 * Display pace, resampled every few seconds rather than on every tick.
 * `active` goes false outside a session, which clears the value.
 */
export function useStablePace(
  elapsedSeconds: number,
  distanceMeters: number,
  unit: PaceUnit,
  active: boolean,
): string {
  const [pace, setPace] = useState(PACE_PLACEHOLDER)
  // The sampler runs on its own timer, so it reads the newest totals from a
  // ref instead of being torn down and rebuilt on every elapsed/distance tick.
  const latest = useRef({ elapsedSeconds, distanceMeters })

  useEffect(() => {
    latest.current = { elapsedSeconds, distanceMeters }
  })

  useEffect(() => {
    if (!active) {
      setPace(PACE_PLACEHOLDER)
      return
    }

    const sample = () => {
      const { elapsedSeconds, distanceMeters } = latest.current
      setPace(paceForDisplay(elapsedSeconds, distanceMeters, unit))
    }

    sample()
    const timer = setInterval(sample, SAMPLE_INTERVAL_MS)
    return () => clearInterval(timer)
  }, [active, unit])

  return pace
}
