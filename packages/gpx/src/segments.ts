import {
  MAX_SEGMENT_METRES, MIN_SEGMENT_METRES, type SegmentMatch, type SegmentPath, type TimedSection,
} from "@repo/types"

type Fix = TimedSection[number]
type Point = SegmentPath[number]
type Gate = { metres: number, error: number, dx: number, dy: number }

const metresPerUnit = Math.PI * 6371000 / 180e5
const longitudeDelta = (delta: number) => (delta + 540e5) % 360e5 - 180e5
const eastScale = (lat: number) => metresPerUnit * Math.cos(lat * Math.PI / 180e5)

function separation(a: Point, b: Point) {
  return Math.hypot((b[0] - a[0]) * metresPerUnit, longitudeDelta(b[1] - a[1]) * eastScale(a[0]))
}

// Choose the last time at the starting position and the first at the
// finish. Stopping anywhere inside the selected section still costs time.
function interpolate(section: TimedSection, metres: number, start = false): Fix {
  let lo = 0
  let hi = section.length - 1
  while (lo < hi) {
    const mid = (lo + hi) >> 1
    if (section[mid][0] < metres || (start && section[mid][0] === metres)) lo = mid + 1
    else hi = mid
  }
  const b = section[hi]
  if (!hi || b[0] === metres) return b
  const a = section[hi - 1]
  const fraction = (metres - a[0]) / (b[0] - a[0])
  return [metres, a[1] + fraction * (b[1] - a[1]), a[2] + fraction * (b[2] - a[2]),
    longitudeDelta(a[3] + fraction * longitudeDelta(b[3] - a[3]))]
}

function elapsed(section: TimedSection, from: number, to: number) {
  return Math.round(interpolate(section, to)[1] - interpolate(section, from, true)[1])
}

export function defineSegment(sections: TimedSection[], startDistance: number, endDistance: number) {
  const distance = endDistance - startDistance
  if (distance < MIN_SEGMENT_METRES || distance > MAX_SEGMENT_METRES) return null
  const section = sections.find(points => points[0][0] <= startDistance && points[points.length - 1][0] >= endDistance)
  if (!section) return null
  const duration = elapsed(section, startDistance, endDistance)
  if (duration <= 0) return null
  const path: SegmentPath = []
  const count = Math.ceil(distance / 15)
  for (let index = 0; index <= count; index++) {
    const fix = interpolate(section, startDistance + index * distance / count)
    path.push([fix[2], fix[3]])
  }
  // Reject stationary GPS wander, including tracks that circle one gate.
  if (!path.some(point => separation(path[0], point) >= 30)) return null
  return { path, attempt: { startDistance, endDistance, duration } }
}

// Project each recorded edge onto a local east/north plane at the gate.
// Collapse nearby hits to the closest crossing, so lingering in the gate
// cannot turn the radius into a shortcut. A later lap is a separate hit.
function crossings(section: TimedSection, [lat, lng]: Point, start: boolean) {
  const hits: Gate[] = []
  const east = eastScale(lat)
  let x = longitudeDelta(section[0][3] - lng) * east
  let y = (section[0][2] - lat) * metresPerUnit
  for (let i = 1; i < section.length; i++) {
    const a = section[i - 1]
    const b = section[i]
    const dx = longitudeDelta(b[3] - a[3]) * east
    const dy = (b[2] - a[2]) * metresPerUnit
    const length2 = dx * dx + dy * dy
    const t = length2 ? Math.max(0, Math.min(1, -(x * dx + y * dy) / length2)) : start ? 1 : 0
    const error = (x + t * dx) ** 2 + (y + t * dy) ** 2
    x = longitudeDelta(b[3] - lng) * east
    y = (b[2] - lat) * metresPerUnit
    if (error > 12 ** 2) continue
    const metres = Math.round(a[0] + t * (b[0] - a[0]))
    const hit = { metres, error, dx, dy }
    const previous = hits[hits.length - 1]
    // Opposite passes through a gate can be only metres apart at a U-turn.
    if (!previous || metres - previous.metres > 30 ||
        (metres !== previous.metres && previous.dx * dx + previous.dy * dy < 0)) hits.push(hit)
    else if (error < previous.error || (start && error === previous.error)) hits[hits.length - 1] = hit
  }
  return hits
}

// Compare ordered checkpoints along the whole course. Merely passing both
// ends, travelling the reverse direction or skipping a bend is insufficient.
function follows(section: TimedSection, path: SegmentPath, from: number, length: number) {
  // Check the direction just inside both gates. The wider checkpoint
  // tolerance alone can admit a reversed start or an early finish.
  const spacing = length / (path.length - 1)
  for (const start of [true, false]) {
    const gate = start ? path[0] : path[path.length - 1]
    const next = start ? path[1] : path[path.length - 2]
    const a = interpolate(section, start ? from : from + length)
    const b = interpolate(section, start ? from + spacing : from + length - spacing)
    const east = eastScale(gate[0])
    const dot = (next[0] - gate[0]) * (b[2] - a[2]) * metresPerUnit ** 2 +
      longitudeDelta(next[1] - gate[1]) * longitudeDelta(b[3] - a[3]) * east ** 2
    if (dot < 0) return false
  }
  for (let i = 1; i < path.length - 1; i++) {
    const point = interpolate(section, from + length * i / (path.length - 1))
    if (separation(path[i], [point[2], point[3]]) > 22) return false
  }
  return true
}

export function matchSegment(sections: TimedSection[], path: SegmentPath, distance: number) {
  let best: SegmentMatch | null = null
  const margin = Math.min(100, distance * 0.06)
  for (const section of sections) {
    if (section[section.length - 1][0] - section[0][0] < distance - margin) continue
    const starts = crossings(section, path[0], true)
    if (!starts.length) continue
    const finishes = crossings(section, path[path.length - 1], false)
    let next = 0
    for (const start of starts) {
      const expected = start.metres + distance
      while (next < finishes.length && finishes[next].metres < expected - margin) next++
      for (let i = next; i < finishes.length && finishes[i].metres <= expected + margin; i++) {
        const finish = finishes[i]
        const duration = elapsed(section, start.metres, finish.metres)
        if (duration <= 0 || (best && duration >= best.duration)) continue
        if (follows(section, path, start.metres, finish.metres - start.metres)) {
          best = { duration, startDistance: start.metres, endDistance: finish.metres }
        }
      }
    }
  }
  return best
}
