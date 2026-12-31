import type { RawTrackpoint } from "./parser"
import { haversineDistance } from "./haversine"
import type { ActivityStreams } from "@repo/types"

/**
 * Builds the time-series arrays stored in `activity_streams`: elevation charts, pace graphs, splits.
 */
export function buildStreams(points: RawTrackpoint[], measure = haversineDistance): ActivityStreams {
  const time: number[] = []
  const distance: number[] = []
  const altitude: number[] = []
  const speed: number[] = []

  const firstTime = points[0]?.time
  const startTime = firstTime?.getTime() ?? 0
  let cumulativeDistance = 0
  // The stream is typed `number[]`, so a missing elevation cannot be null. Carry
  // the last known value forward instead of dropping to sea level, which would
  // invent a climb/fall on the next segment of the chart.
  let lastElevation = 0

  for (let i = 0; i < points.length; i++) {
    const p = points[i]

    // Without a timestamp on the first point, fall back to sample indices for
    // the whole track; mixing epoch seconds with indices corrupts the chart.
    const t = firstTime && p.time ? (p.time.getTime() - startTime) / 1000 : i
    time.push(Math.round(t))

    if (i > 0 && !p.segmentStart) {
      const prev = points[i - 1]
      cumulativeDistance += measure(prev.lat, prev.lng, p.lat, p.lng)
    }
    distance.push(Math.round(cumulativeDistance))

    if (p.ele != null) lastElevation = p.ele
    altitude.push(lastElevation)

    if (i === 0 || p.segmentStart) {
      speed.push(0)
    } else {
      const prev = points[i - 1]
      const segDist = measure(prev.lat, prev.lng, p.lat, p.lng)
      const segTime =
        prev.time && p.time
          ? (p.time.getTime() - prev.time.getTime()) / 1000
          : 1
      speed.push(segTime > 0 ? parseFloat((segDist / segTime).toFixed(3)) : 0)
    }
  }

  return { timeData: time, distanceData: distance, altitudeData: altitude, speedData: speed }
}