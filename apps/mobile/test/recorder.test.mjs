import assert from "node:assert/strict"
import { test } from "node:test"
import { computeElevationGainMeters, gpsSignal, recordingSegments } from "../src/lib/recorderStats.ts"

function fix(longitude, altitude, pausedDurationMs) {
  return { longitude, latitude: 13, altitude, pausedDurationMs }
}

test("the recorder never feeds a single fix or a pause gap to a GeoJSON line", () => {
  assert.deepEqual(recordingSegments([]), [])
  assert.deepEqual(recordingSegments([fix(1, 10)]), [])
  const track = [
    fix(1, 10), fix(2, 15), fix(3, 16),
    fix(4, 52, 0),
    fix(5, 87, 1000), fix(6, 92),
    fix(7, 100, 2000),
  ]
  assert.deepEqual(recordingSegments(track), [
    [[1, 13], [2, 13], [3, 13]],
    [[5, 13], [6, 13]],
  ])
  assert.equal(computeElevationGainMeters(track), 10)
})

test("a long track stays in order and a resumed segment starts with its own first fix", () => {
  const points = Array.from({ length: 2000 }, (_, index) =>
    fix(index / 1000, 50, index === 1200 ? 10000 : undefined))
  const segments = recordingSegments(points)
  assert.deepEqual(segments.map(line => line.length), [1200, 800])
  assert.deepEqual(segments.flat(), points.map(point => [point.longitude, point.latitude]))
})

test("GPS needs a fix and a usable accuracy estimate before it shows ready", () => {
  assert.equal(gpsSignal(null, 0), "acquiring")
  assert.equal(gpsSignal({ accuracy: 5, timestamp: 0 }, 30001), "weak")
  for (const accuracy of [null, -1, NaN, 36, 100]) {
    assert.equal(gpsSignal({ accuracy, timestamp: 0 }, 1000), "weak")
  }
  for (const accuracy of [0, 10, 35]) assert.equal(gpsSignal({ accuracy, timestamp: 0 }, 1000), "acquired")
})
