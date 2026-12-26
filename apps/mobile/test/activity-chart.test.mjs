import assert from "node:assert/strict"
import { test } from "node:test"
import {
  buildChartData,
  formatGrade,
  MAX_POINTS,
  profileDistance,
} from "../src/components/charts/chartMath.ts"
import { activityMetrics } from "../src/lib/activityMetrics.ts"

test("a long profile keeps both ends and brief summits and dips within the sample budget", () => {
  for (const count of [MAX_POINTS, MAX_POINTS + 1, 999, 10000]) {
    const meters = Array.from({ length: count }, (_, i) => i * 5)
    const altitude = Array(count).fill(100)
    altitude[123] = 111
    altitude[124] = 92
    const points = buildChartData(meters, altitude, "meters")
    assert.ok(points.length <= MAX_POINTS)
    assert.equal(points[0].meters, 0)
    assert.equal(points.at(-1).meters, meters.at(-1))
    assert.ok(points.some(point => point.altitude === 111))
    assert.ok(points.some(point => point.altitude === 92))
    assert.ok(points.every((point, i) => !i || point.meters > points[i - 1].meters))
  }
})

test("closely spaced fixes stay distinct and grade is independent of elevation units", () => {
  const distance = [0, 2, 4, 6]
  const altitude = [10, 10.2, 10.4, 10.6]
  const metric = buildChartData(distance, altitude, "meters")
  const imperial = buildChartData(distance, altitude, "feet")
  assert.deepEqual(metric.map(point => point.meters), distance)
  assert.deepEqual(metric.map(point => point.grade), [10, 10, 10, 10])
  assert.deepEqual(imperial.map(point => point.grade), metric.map(point => point.grade))
  assert.equal(imperial.at(-1).altitude, 35)
  assert.equal(formatGrade(-3.5), "−3.5%")
})

test("short, flat and below-sea-level profiles stay readable", () => {
  const points = buildChartData([0, 1], [-12, -12], "meters")
  assert.deepEqual(points.map(point => [point.altitude, point.grade]), [[-12, 0], [-12, 0]])
  assert.equal(profileDistance(83, 84, "metric"), "83 m")
  assert.equal(profileDistance(83, 84, "imperial"), "272 ft")
  assert.equal(profileDistance(1200, 5000, "metric"), "1.20 km")
  assert.equal(profileDistance(1609, 5000, "imperial"), "1.00 mi")
})

test("a climb uses its local grade even when a long ride is downsampled", () => {
  const meters = Array.from({ length: 10000 }, (_, i) => i * 10)
  const altitude = meters.map((_, i) => Math.min(i, 4))
  altitude[0] = NaN
  altitude[9999] = NaN
  const points = buildChartData(meters, altitude, "meters")
  assert.equal(points[0].meters, 10)
  assert.equal(points[0].grade, 10)
  assert.equal(points.at(-1).meters, 99980)
  assert.equal(points.at(-1).grade, 0)
})

test("the summary and chart agree on short distances and respect the sport and units", () => {
  const activity = { type: "run", distance: 84, duration: 42, elevationGain: 12, elevationLoss: 0,
    maxSpeedMps: null, user: { preferences: null } }
  const run = activityMetrics(activity)
  assert.equal(`${run.distance} ${run.distanceUnit}`, profileDistance(84, 84, "metric"))
  assert.deepEqual(run.primary, { label: "Avg pace", value: "8:20 /km" })
  assert.equal(run.maxSpeed, "—")
  const ride = activityMetrics({ ...activity, type: "ride", distance: 16093, duration: 3600,
    user: { preferences: { distanceUnit: "imperial", speedUnit: "mph", elevationUnit: "feet" } } })
  assert.deepEqual(ride.primary, { label: "Avg speed", value: "10.0 mph" })
  assert.equal(ride.duration, "1:00:00")
  assert.equal(ride.gain, "39 ft")
  assert.equal(`${ride.distance} ${ride.distanceUnit}`, profileDistance(16093, 16093, "imperial"))
  assert.equal(activityMetrics({ ...activity, distance: 0 }).primary.value, "—")
})

test("stationary and malformed samples cannot create invalid points or slopes", () => {
  assert.deepEqual(buildChartData([], [], "meters"), [])
  assert.deepEqual(buildChartData([0, 1], [345], "meters"), [])
  assert.deepEqual(buildChartData([0, 0, 0], [100, 110, 100], "meters"), [])
  const points = buildChartData([0, NaN, 2, 3, 4, 4, 8], [10, 12, Infinity, null, 9, 9, 8], "meters")
  assert.deepEqual(points.map(point => point.meters), [0, 4, 8])
  assert.ok(points.every(point => Number.isFinite(point.grade)))
})
