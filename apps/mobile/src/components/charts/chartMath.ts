import { metersToElevation, type DistanceUnit, type ElevationUnit } from "@repo/units"
import { activityDistance } from "../../lib/activityMetrics"

export type ChartPoint = {
  // Keep full precision for the x axis. Rounding to km/mi here merges nearby fixes.
  meters: number
  altitude: number
  grade: number
}

export const MAX_POINTS = 500
export const GRADE_SMOOTHING_WINDOW = 2
export const GRADE_CLAMP = 50
export const MIN_DIST_FOR_GRADE_M = 0.5

export function clampGrade(grade: number): number {
  if (!Number.isFinite(grade)) return 0
  return Math.min(GRADE_CLAMP, Math.max(-GRADE_CLAMP, grade))
}

export function formatGrade(grade: number): string {
  if (!Number.isFinite(grade)) return "—"
  const sign = grade > 0.05 ? "+" : grade < -0.05 ? "−" : ""
  return `${sign}${Math.abs(grade).toFixed(1)}%`
}

export function profileDistance(meters: number, totalMeters: number, unit: DistanceUnit) {
  const { distance, distanceUnit } = activityDistance(meters, unit, totalMeters)
  return `${distance} ${distanceUnit}`
}

// Keep both endpoints and the low and high point in each bucket, in track order.
// Simple strides can skip the peak or cut the profile short of the finish.
function profileIndices(altitudes: number[], fixes: number[]) {
  const count = fixes.length
  if (count <= MAX_POINTS) return Array.from({ length: count }, (_, i) => i)

  const indices = [0]
  const buckets = (MAX_POINTS - 2) / 2
  for (let b = 0; b < buckets; b++) {
    const start = 1 + Math.floor(b * (count - 2) / buckets)
    const stop = 1 + Math.floor((b + 1) * (count - 2) / buckets)
    let low = start
    let high = start
    for (let i = start + 1; i < stop; i++) {
      const altitude = altitudes[fixes[i]]
      if (altitude < altitudes[fixes[low]]) low = i
      if (altitude >= altitudes[fixes[high]]) high = i
    }
    indices.push(Math.min(low, high))
    if (low !== high) indices.push(Math.max(low, high))
  }
  indices.push(count - 1)
  return indices
}

export function buildChartData(
  distanceData: number[],
  altitudeData: number[],
  elevationUnit: ElevationUnit,
): ChartPoint[] {
  const count = Math.min(distanceData.length, altitudeData.length)
  if (count < 2) return []

  const fixes: number[] = []
  let lastDistance = -1
  for (let i = 0; i < count; i++) {
    const meters = distanceData[i]
    if (!Number.isFinite(meters) || !Number.isFinite(altitudeData[i]) || meters < 0 || meters <= lastDistance) continue
    fixes.push(i)
    lastDistance = meters
  }
  if (fixes.length < 2) return []

  // Use the neighbouring raw fixes for each slope. Changing the rendering
  // budget or the athlete's display units must not change a point's grade.
  return profileIndices(altitudeData, fixes).map(i => {
    const start = Math.max(1, i - GRADE_SMOOTHING_WINDOW)
    const end = Math.min(fixes.length - 1, i + GRADE_SMOOTHING_WINDOW)
    let sum = 0
    let samples = 0
    for (let j = start; j <= end; j++) {
      const previous = fixes[j - 1]
      const current = fixes[j]
      const delta = distanceData[current] - distanceData[previous]
      if (delta < MIN_DIST_FOR_GRADE_M) continue
      sum += clampGrade(100 * (altitudeData[current] - altitudeData[previous]) / delta)
      samples++
    }
    return {
      meters: distanceData[fixes[i]],
      altitude: metersToElevation(altitudeData[fixes[i]], elevationUnit),
      grade: samples ? Number((sum / samples).toFixed(1)) : 0,
    }
  })
}
