import assert from "node:assert/strict"
import { createRequire } from "node:module"
import test from "node:test"

const require = createRequire(import.meta.url)
const { analyzeTimedTrack } = require("@repo/gpx")
const { normalizeGpxActivity, normalizeManualActivity, normalizeMobileActivity } = require("../../web/lib/normalization/index.ts")

const epoch = Date.UTC(2026, 11, 1)
const lat = metres => metres * 180 / (Math.PI * 6371000)
const point = (metres, seconds) => ({ lat: lat(metres), lng: 0, time: new Date(epoch + seconds * 1000), ele: 0 })
const run = samples => analyzeTimedTrack(samples, "run").efforts
const sequence = (length, step = 100) => Array.from({ length }, (_, i) => point(i * step, i * 20))

test("the fastest section can start or end between GPS fixes", () => {
  const points = times => times.map((time, i) => point(i * 90, time))
  assert.deepEqual(run(points([0, 27, 39, 51, 63, 75])), [{ distance: 400, duration: 60, startDistance: 50 }])
  assert.deepEqual(run(points([0, 12, 24, 36, 48, 75])), [{ distance: 400, duration: 60, startDistance: 0 }])
  assert.deepEqual(run(sequence(5)), [{ distance: 400, duration: 80, startDistance: 0 }])
  assert.deepEqual(run(sequence(5, 99.99)), [])
  assert.deepEqual(run(sequence(51)).at(-1), { distance: 5000, duration: 1000, startDistance: 0 })
  assert.deepEqual(analyzeTimedTrack(sequence(51), "ride").efforts, [{ distance: 5000, duration: 1000, startDistance: 0 }])
})

test("stationary time counts only inside a section and the first tied effort wins", () => {
  const points = [0, 0, 100, 200, 200, 300, 400, 400].map((m, i) => point(m, i * 20))
  assert.deepEqual(run(points), [{ distance: 400, duration: 100, startDistance: 0 }])
  assert.equal(run(sequence(36))[0].startDistance, 0)
})

test("no timed record crosses a pause, missing or invalid time, clock reset, jump or signal gap", () => {
  for (const patch of [
    { segmentStart: true }, { time: null }, { time: new Date(Number.NaN) }, { time: point(0, 20).time },
    { time: point(0, 19).time }, { time: point(0, 51).time }, { lat: lat(999) },
  ]) {
    const samples = sequence(5)
    Object.assign(samples[2], patch)
    assert.deepEqual(run(samples), [])
  }
  const recovered = sequence(8)
  recovered[2].time = null
  assert.deepEqual(run(recovered), [{ distance: 400, duration: 80, startDistance: 300 }])
  const split = sequence(7)
  split[2].segmentStart = true
  assert.deepEqual(run(split), [{ distance: 400, duration: 80, startDistance: 100 }])
})

test("GPX imports keep segment and bad-coordinate gaps out of distance and records", () => {
  const tags = sequence(6).map(p => `<trkpt lat="${p.lat}" lon="0"><time>${p.time.toISOString()}</time></trkpt>`)
  const parse = gap => normalizeGpxActivity({ title: "Test",
    xmlContent: `<gpx><trk><trkseg>${tags.slice(0, 3).join("")}${gap}${tags.slice(3).join("")}</trkseg></trk></gpx>` })
  assert.equal(parse("").efforts.length, 1)
  for (const gap of ["</trkseg><trkseg>", "</trkseg></trk><trk><trkseg>", '<trkpt lat="bad" lon="0"/>']) {
    const activity = parse(gap)
    assert.equal(activity.distance, 400)
    assert.equal(activity.streams.distanceData.at(-1), 400)
    assert.deepEqual(activity.efforts, [])
  }
  assert.deepEqual(normalizeGpxActivity({ title: "Untimed",
    xmlContent: `<gpx><trk><trkseg>${tags.join("").replaceAll(/<time>.*?<\/time>/g, "")}</trkseg></trk></gpx>` }).efforts, [])
})

test("recordings use raw samples and the client cannot supply timed achievements", () => {
  const points = sequence(6).map(({ lat, time }) => ({ latitude: lat, longitude: 0, timestamp: +time }))
  const input = { title: "Test", type: "run", distanceMeters: 500, durationSeconds: 100, startedAt: epoch, points }
  assert.equal(normalizeMobileActivity(input).efforts[0].duration, 80)
  points[3].pausedDurationMs = 5000
  assert.deepEqual(normalizeMobileActivity(input).efforts, [])
  assert.deepEqual(normalizeManualActivity({
    title: "Test", type: "run", distance: 5, duration: 1000, efforts: [{ distance: 5000, duration: 1 }],
  }).efforts, [])
})

test("highlights keep sports and event ranks separate and use the selected units", () => {
  const { recordHighlights, recordValue, eventName } = require("../src/lib/records.ts")
  const run = { type: "run", kind: "timed", rank: 1, distance: 5000, value: 1614 }
  const ride = { ...run, type: "ride", value: 501 }
  const longest = { ...run, kind: "longest", distance: 0, value: 1609 }
  const runnerUp = { ...run, rank: 2, value: 1812 }
  const rows = [longest, ride, run, runnerUp]
  assert.deepEqual(recordHighlights(rows, "all"), [run, runnerUp])
  assert.deepEqual(recordHighlights(rows, "ride"), [ride])
  assert.deepEqual(recordHighlights(rows, "swim"), [])
  assert.equal(recordValue(run, {}), "26:54")
  assert.equal(recordValue(longest, { distanceUnit: "imperial" }), "1 mi")
  assert.equal(eventName(21098), "Half marathon")
})

test("mobile GPS jitter cannot extend the recording or earn a 400 m record", () => {
  const points = Array.from({ length: 120 }, (_, i) => ({
    latitude: lat(i <= 20 ? i * 0.4 : 8 + (i - 20) * 4), longitude: 0, timestamp: epoch + i * 1000,
  }))
  const activity = normalizeMobileActivity({ title: "Run", type: "run", distanceMeters: 396,
    durationSeconds: 119, startedAt: epoch, points })
  assert.deepEqual(activity.efforts, [])
  assert.equal(activity.sections[0].at(-1)[0], activity.distance)
  assert.equal(activity.streams.distanceData.at(-1), activity.distance)
})
