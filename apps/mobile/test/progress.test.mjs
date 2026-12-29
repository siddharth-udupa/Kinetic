import assert from "node:assert/strict"
import test from "node:test"
import { HistoryQuery } from "../../../packages/validation/src/profile.ts"
import {
  chartCeiling, distanceLabel, historyParams, nearestWeek, progressCalendar, shiftDay, weekLabel,
} from "../src/lib/progress.ts"

const example = {
  firstMonday: "2026-10-05",
  groups: [
    { date: "2026-10-08", type: "run", count: 1, distance: 3460, duration: 1740, timed: 1, gain: 3 },
    { date: "2026-10-10", type: "run", count: 1, distance: 6400, duration: 2880, timed: 1, gain: 5 },
    { date: "2026-10-10", type: "ride", count: 1, distance: 15000, duration: 2700, timed: 1, gain: 70 },
    { date: "2026-12-21", type: "run", count: 2, distance: 100, duration: 60, timed: 1, gain: 0 },
  ],
}

test("the profile example reconciles across the week, sport, log and gaps", () => {
  const runs = progressCalendar(example, "run")
  const all = progressCalendar(example, "all")
  assert.equal(runs.length, 12)
  assert.equal(runs[0].monday, "2026-10-05")
  assert.equal(runs[11].monday, "2026-12-21")
  assert.equal(all[11].days[6].date, "2026-12-27")
  const totals = w => [w.count, w.activeDays, w.distance, w.duration, w.gain]
  assert.deepEqual(totals(runs[0]), [2, 2, 9860, 4620, 8])
  assert.deepEqual(totals(all[0]), [3, 2, 24860, 7320, 78])
  assert.equal(all[0].days[5].distance, 21400)
  assert.equal(runs[0].days[5].distance, 6400)
  assert.equal(runs[11].timed, 1)
  assert.equal(all[8].count, 0)
  assert.equal(progressCalendar(example, "swim").flatMap(w => w.days).filter(d => d.count === 0).length, 84)
})

test("calendar labels and plot selection handle both edges, DST and New Year", () => {
  assert.equal(weekLabel("2026-10-05"), "5–11 Oct 2026")
  assert.equal(weekLabel("2026-11-30"), "30 Nov–6 Dec 2026")
  assert.equal(weekLabel("2026-12-28"), "28 Dec 2026–3 Jan 2027")
  assert.equal(shiftDay("2026-11-01", 1), "2026-11-02")
  assert.deepEqual([-3, 0, 6, 10, 109, 114].map(x => nearestWeek(x, 110)), [0, 0, 1, 1, 11, 11])
  for (const value of [0, 0.01, 0.123, 1, 9.86, 10.88, 501.234]) {
    assert.ok(chartCeiling(value) > 0 && chartCeiling(value) >= value)
  }
  assert.equal(distanceLabel(9860, "metric"), "9.86 km")
  assert.equal(distanceLabel(9860, "imperial"), "6.13 mi")
  assert.equal(distanceLabel(1, "metric"), "<0.01 km")
})

test("history filters round trip keywords and enforce the private query contract", () => {
  const params = historyParams({ week: "2026-10-05", day: "2026-10-10", sport: "run" }, "  a+b & 50%  ", "Asia/Kolkata")
  assert.deepEqual(HistoryQuery.parse(Object.fromEntries(new URLSearchParams(params))), {
    day: "2026-10-10", sport: "run", q: "a+b & 50%", timeZone: "Asia/Kolkata",
  })
  for (const invalid of [
    { week: "2026-10-06" }, { week: "2026-10-05", day: "2026-10-10" }, { day: "2026-02-30" },
    { sport: "other" }, { q: "x".repeat(101) }, { userId: "someone-else" }, { cursor: "bad" },
    { timeZone: "Mars/Moon" }, { timeZone: "+02:00" }, { day: "0000-01-01" },
  ]) assert.equal(HistoryQuery.safeParse(invalid).success, false)
})
