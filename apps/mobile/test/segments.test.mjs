import assert from "node:assert/strict"
import { createRequire } from "node:module"
import test from "node:test"

const require = createRequire(import.meta.url)
const { analyzeTimedTrack, defineSegment, matchSegment } = require("@repo/gpx")
const { segmentInput, segmentMetres, moveBoundary, selectedTrace } = require("../src/lib/segments.ts")
const { normalizeMobileActivity, normalizeManualActivity } = require("../../web/lib/normalization/index.ts")
const degrees = m => m * 180 / (Math.PI * 6371000)
const epoch = Date.UTC(2025, 0, 1)
const fixes = (count, step = 10) => Array.from({ length: count }, (_, i) => ({
  lat: degrees(i * step), lng: 0, time: new Date(epoch + i * 3000),
}))
const timed = points => analyzeTimedTrack(points, "run").sections
const line = (count, step = 10) => Array.from({ length: count }, (_, i) => [i * step, i * 3, i * step, 0])

test("segment editor distances preserve whole metres and its preview clips at both markers", () => {
  for (const unit of ["metric", "imperial"]) {
    for (let metres = 0; metres <= 140000; metres += 37) {
      assert.equal(segmentMetres(segmentInput(metres, unit), unit), metres)
    }
    for (const input of ["-1", "", ".", "1.00.5", "Infinity", "a2"]) assert.equal(segmentMetres(input, unit), null)
  }
  assert.equal(segmentMetres("2,5", "metric"), 2500)
  assert.equal(segmentMetres(".25", "imperial"), 402)
  const bounds = { from: 200, to: 14000 }
  const range = { from: 600, to: 1100 }
  assert.equal(moveBoundary(bounds, range, "from", 40).from, 200)
  assert.equal(moveBoundary(bounds, range, "from", 1800).from, 900)
  assert.equal(moveBoundary(bounds, range, "to", 75).to, 800)
  assert.equal(moveBoundary(bounds, range, "to", 12000).to, 10600)
  const track = { trace: [[0, 0], [80, 100], [90, 0]], distances: [200, 1000, 1200] }
  assert.deepEqual(selectedTrace(track, range), [[40, 50], [80, 100], [85, 50]])
  assert.deepEqual(selectedTrace(track, { from: 200, to: 1200 }), track.trace)
})

test("only timed, continuous GPS can define a segment, even when a workout has several parts", () => {
  const route = fixes(61)
  const sample = i => route[i].time
  for (const change of [
    { segmentStart: true }, { time: null }, { time: sample(29) }, { time: new Date(+sample(29) + 31000) },
    { lat: degrees(900) }, { time: new Date("invalid") },
  ]) {
    const track = timed(route.map((point, i) => i === 30 ? { ...point, ...change } : point))
    assert.equal(track.length, 2)
    assert.equal(defineSegment(track, 50, 500), null)
    assert.ok(defineSegment(track, 0, 200))
    assert.ok(defineSegment(track, track[1][0][0], track[1][0][0] + 220))
    assert.equal(matchSegment(track, defineSegment(timed(route), 50, 500).path, 450), null)
  }
  const longEdges = fixes(8, 70).map((fix, i) => ({ ...fix, time: new Date(epoch + i * 10000) }))
  const sparse = analyzeTimedTrack(longEdges, "run")
  assert.equal(sparse.efforts.length, 1)
  assert.deepEqual(sparse.sections, [])
  const points = route.map(({ lat, time }) => ({ latitude: lat, longitude: 0, timestamp: +time }))
  points[30].pausedDurationMs = 2500
  const data = normalizeMobileActivity({ title: "Intervals", type: "run", distanceMeters: 900, durationSeconds: 180,
    startedAt: epoch, points, sections: [line(500)] })
  assert.deepEqual(data.sections.map(s => [s[0][0], s.at(-1)[0]]), [[0, 290], [290, 590]])
  assert.deepEqual(normalizeManualActivity({ title: "Run", type: "run", distance: 5, duration: 300, sections: data.sections }).sections, [])
})

test("interpolated gates tolerate modest GPS drift but reject a reverse, shortcut, detour and partial track", () => {
  const track = [line(121)]
  const { path, attempt } = defineSegment(track, 115, 1115)
  assert.deepEqual(attempt, { startDistance: 115, endDistance: 1115, duration: 300 })
  assert.deepEqual(matchSegment(track, path, 1000), attempt)
  const shifted = line(61, 20).map(([m, s, lat]) => [m, s, lat, 5])
  assert.deepEqual(matchSegment([shifted], path, 1000), { ...attempt, duration: 150 })
  assert.equal(matchSegment([shifted.map(([m, s, lat]) => [m, s, 1200 - lat, 0])], path, 1000), null)
  assert.equal(matchSegment([shifted.map(([m, s, lat]) => [m, s, lat, 27])], path, 1000), null)
  assert.equal(matchSegment([shifted.map(([m, s, lat]) => [m, s, lat, m > 300 && m < 550 ? 50 : 0])], path, 1000), null)
  assert.equal(matchSegment([shifted.map(([m, s, lat]) => [m * 1.2, s, lat, 0])], path, 1000), null)
  assert.equal(matchSegment([shifted.slice(10)], path, 1000), null)
  for (const range of [[1, 200], [0, 10001], [-1, 1000], [700, 1201], [500, 0]]) {
    assert.equal(defineSegment(track, ...range), null)
  }
  assert.equal(defineSegment([line(101).map(([m, s]) => [m, s, m % 10, 0])], 100, 600), null)
})

test("match the fastest lap, include interior stopped time and exclude the wait at each gate", () => {
  const points = line(51)
  points.push(...line(51).slice(1).map(([m, s]) => [500 + m, 150 + s, 500 - m, 0]))
  points.push(...line(51).slice(1).map(([m, s]) => [1000 + m, 300 + s * 2 / 3, m, 0]))
  const { path } = defineSegment([points], 0, 500)
  assert.deepEqual(matchSegment([points], path, 500), { startDistance: 1000, endDistance: 1500, duration: 100 })
  const stopped = [[0, 0, 0, 0], [0, 10, 0, 0], [100, 30, 100, 0], [100, 45, 100, 0],
    [200, 65, 200, 0], [200, 90, 200, 0]]
  const selection = defineSegment([stopped], 0, 200)
  assert.equal(selection.attempt.duration, 55)
  assert.deepEqual(matchSegment([stopped], selection.path, 200), selection.attempt)
})

test("a closed loop must follow its bends in order, including across the antimeridian", () => {
  const loop = line(81).map(([m, s], i) => {
    const angle = i * Math.PI / 40
    const lng = 18e6 + Math.round(115 * Math.sin(angle))
    return [m, s, Math.round(115 * Math.cos(angle)), lng > 18e6 ? lng - 36e6 : lng]
  })
  const { path, attempt } = defineSegment([loop], 0, 800)
  assert.deepEqual(matchSegment([loop], path, 800), attempt)
  assert.equal(matchSegment([loop.map(([m, s, lat, lng]) => [m, s, lat, -lng])], path, 800), null)
})

test("a turnaround ten metres after the start cannot shorten or hide a segment", () => {
  const sections = timed(fixes(141, 5).map((fix, i) => ({
    ...fix, lat: degrees(110 - Math.abs(i * 5 - 110)), time: new Date(epoch + i * 2000),
  })))
  for (const end of [300, 600]) {
    const { path, attempt } = defineSegment(sections, 100, end)
    assert.deepEqual(matchSegment(sections, path, end - 100), attempt)
  }
})
