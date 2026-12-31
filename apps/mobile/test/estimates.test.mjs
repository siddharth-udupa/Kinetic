import assert from "node:assert/strict"
import test from "node:test"
import { finishTime, paceSeconds, runningEstimate } from "../src/lib/estimates.ts"
import { shiftDay } from "../src/lib/progress.ts"

const today = "2026-12-21"
const rows = [1440, 1510, 1480, 1570, 1590].map((duration, index) =>
  ({ duration, distance: 5000, date: shiftDay(today, -index * 7) }))

test("rolling estimates use each prior three results and measure errors on later observations", () => {
  const result = runningEstimate([...rows, { ...rows[0], distance: 10000, duration: 3000 }], 5000, today)
  assert.equal(result.duration, 1480)
  assert.equal(result.change, -30)
  // Prediction 1510 vs 1440 and 1570 vs 1510.
  assert.equal(result.error, 65)
  assert.equal(result.lower, 1415)
  assert.equal(result.upper, 1545)
  assert.equal(result.checks, 2)
  assert.deepEqual(result.inputs, rows)
})

test("no estimates with too few recent efforts, stale results, future workouts or another distance", () => {
  assert.equal(runningEstimate(rows.slice(1), 5000, today), null)
  assert.equal(runningEstimate(rows, 5000, shiftDay(today, 28)), null)
  assert.equal(runningEstimate(rows, 5000, shiftDay(today, -1)), null)
  assert.equal(runningEstimate(rows, 10000, today), null)
  assert.equal(runningEstimate([...rows.slice(0, 4), { ...rows[4], date: shiftDay(today, -90) }], 5000, today), null)
})

test("pace calculator respects pace units and keeps fractions until the last second", () => {
  assert.equal(finishTime(paceSeconds("5", "41"), "min/km", 5000), 1705)
  assert.equal(finishTime(480, "min/mi", 10000), 2983)
  assert.equal(finishTime(360, "min/km", 21097.5), 7595)
  assert.equal(paceSeconds("6", ""), 360)
  for (const [m, s] of [["0", "0"], ["5", "60"], ["", ""], ["1a", "1"], ["-1", "20"]]) {
    assert.equal(paceSeconds(m, s), null)
  }
})
