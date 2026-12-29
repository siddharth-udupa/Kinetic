import type { ActivityEffortInput, ActivityTypes } from "@repo/types"
import { haversineDistance } from "./haversine"
import type { RawTrackpoint } from "./parser"

// Conservative continuity limits for GPS-based efforts. Invalid edges split a
// track, so a later clean section can still qualify independently.
const sports = {
  run: { maxSpeed: 12, distances: [400, 1000, 5000, 10000, 15000, 21097.5, 42195] },
  ride: { maxSpeed: 35, distances: [5000, 10000, 20000, 40000, 50000, 100000] },
  walk: { maxSpeed: 5, distances: [1000, 5000, 10000] },
  hike: { maxSpeed: 5, distances: [1000, 5000, 10000] },
  swim: { maxSpeed: 3, distances: [100, 400, 1000, 1500] },
}
const maxGapMs = 30_000
const epsilon = 1e-6 // metres, only to absorb floating point noise

type Sample = { metres: number, ms: number }
type Window = { start: number, elapsedMs: number }

function at(a: Sample, b: Sample, metres: number) {
  if (metres <= a.metres) return a.ms
  if (metres >= b.metres) return b.ms
  return a.ms + (b.ms - a.ms) * (metres - a.metres) / (b.metres - a.metres)
}

// Elapsed time is linear between changes of either boundary's GPS edge.
// The optimum therefore has a sampled start OR a sampled finish. Two forward
// cursors check both cases, taking the earliest finish and latest start when
// stationary samples share a position. A stop inside a window still counts.
function fastest(samples: Sample[], target: number, previous?: Window) {
  let winner = previous
  function consider(start: number, ms: number) {
    if (!winner || ms < winner.elapsedMs - 1e-4 ||
        (Math.abs(ms - winner.elapsedMs) <= 1e-4 && start < winner.start)) {
      winner = { start, elapsedMs: ms }
    }
  }

  let end = 1
  for (const first of samples) {
    const finish = first.metres + target
    while (end < samples.length && samples[end].metres < finish - epsilon) end++
    if (end === samples.length) break
    consider(first.metres, at(samples[end - 1], samples[end], finish) - first.ms)
  }

  let start = 0
  for (const last of samples) {
    const from = last.metres - target
    if (from < samples[0].metres - epsilon) continue
    while (samples[start + 1].metres <= from + epsilon) start++
    consider(Math.max(0, from), last.ms - at(samples[start], samples[start + 1], from))
  }
  return winner
}

export function computeBestEfforts(
  points: RawTrackpoint[], sport: ActivityTypes,
  timestamp: (index: number) => number | undefined = index => points[index].time?.getTime(),
): ActivityEffortInput[] {
  const { maxSpeed, distances } = sports[sport]
  const winners = new Map<number, Window>()
  const samples: Sample[] = []
  let metres = 0
  function finish() {
    if (samples.length > 1) {
      const length = samples[samples.length - 1].metres - samples[0].metres
      for (const target of distances) {
        if (length + epsilon < target) break
        const best = fastest(samples, target, winners.get(target))
        if (best) winners.set(target, best)
      }
    }
    samples.length = 0
  }
  for (let index = 0; index < points.length; index++) {
    const point = points[index]
    const previous = points[index - 1]
    const step = !previous || point.segmentStart ? 0 :
      haversineDistance(previous.lat, previous.lng, point.lat, point.lng)
    const ms = timestamp(index)
    if (!Number.isFinite(step)) return []
    metres += step
    if (ms === undefined || !Number.isFinite(ms) || Math.abs(ms) > 8.64e15) {
      finish()
      continue
    }
    const last = samples[samples.length - 1]
    if (last) {
      const elapsed = ms - last.ms
      if (point.segmentStart || elapsed <= 0 || elapsed > maxGapMs || step * 1000 > maxSpeed * elapsed + epsilon) {
        finish()
      }
    }
    samples.push({ metres, ms })
  }
  finish()
  return Array.from(winners, ([distance, best]) => ({
    distance: Math.round(distance),
    startDistance: Math.round(best.start),
    duration: Math.round(best.elapsedMs / 1000),
  }))
}
