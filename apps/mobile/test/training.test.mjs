import assert from "node:assert/strict"
import test from "node:test"
import { GoalInput, RatingInput } from "../../../packages/validation/src/profile.ts"
import { activeGoal, effortPoints, goalProgress, goalValue, parseGoal } from "../src/lib/training.ts"
import { progressCalendar } from "../src/lib/progress.ts"

const weekly = { sport: "run", week: "2026-10-05", metric: "count", target: 3 }

test("weekly targets roll forward by sport, stop on the selected Monday and keep their old values", () => {
  const goals = [
    { ...weekly, week: "2026-10-26", target: 0 },
    { ...weekly, week: "2026-10-12", target: 4 },
    weekly,
  ]
  assert.equal(activeGoal(goals, "ride", "2026-10-19"), undefined)
  assert.equal(activeGoal(goals, "run", "2026-09-28"), undefined)
  assert.equal(activeGoal(goals, "run", "2026-10-05").target, 3)
  assert.equal(activeGoal(goals, "run", "2026-10-19").target, 4)
  assert.equal(activeGoal(goals, "run", "2026-10-26"), undefined)
  const completed = goalProgress(weekly, { count: 5 }, "metric")
  assert.deepEqual([completed.fraction, completed.label, completed.status], [1, "5 of 3 runs", "Goal reached"])
  const below = goalProgress(weekly, { count: 2 }, "metric")
  assert.equal(below.status, "1 run left")
  const time = goalProgress({ ...weekly, metric: "duration", target: 5400 }, { count: 3, duration: 3600, timed: 2 }, "metric")
  assert.equal(time.incomplete, true)
  assert.equal(time.status, "30m left")
})

test("goal inputs convert once and reject unknown units, non-Mondays and out-of-range targets", () => {
  assert.equal(parseGoal("duration", "90", "metric"), 5400)
  assert.equal(goalValue("duration", 5400, "metric"), "90")
  assert.equal(parseGoal("distance", "10,5", "metric"), 10500)
  assert.equal(parseGoal("distance", "1", "imperial"), 1609)
  assert.equal(goalValue("distance", 1609, "imperial"), "1")
  for (const input of ["-2", "1.5", "10a", "0", "1001"]) assert.equal(parseGoal("count", input, "metric"), null)
  assert.ok(GoalInput.safeParse(weekly).success)
  for (const change of [
    { sport: "row" }, { target: 0.5 }, { target: -5 }, { week: "2026-10-06" }, { userId: "other" },
    { metric: "calories" }, { metric: "duration", target: 61 }, { metric: "duration", target: 604860 },
  ]) assert.equal(GoalInput.safeParse({ ...weekly, ...change }).success, false)
})

test("effort sums seconds before rounding, omits missing ratings and follows the sport", () => {
  const group = { count: 2, timed: 2, rated: 1, duration: 1000, gain: 0, distance: 0, effortSeconds: 600, type: "run" }
  const data = { firstMonday: "2026-10-05", groups: [
    { ...group, date: "2026-10-05", effortSeconds: 618 },
    { ...group, date: "2026-10-06", effortSeconds: 618 },
    { ...group, date: "2026-10-06", type: "walk" },
  ] }
  const runs = progressCalendar(data, "run")
  assert.equal(effortPoints(runs[0]), 21)
  assert.equal(runs[0].rated, 2)
  assert.equal(runs[0].count, 4)
  assert.equal(effortPoints(runs[1]), null)
  assert.equal(effortPoints(progressCalendar(data, "all")[0]), 31)
  const activityId = "00000000-0000-8000-8000-000000000000"
  for (const rating of [null, 1, 10]) assert.ok(RatingInput.safeParse({ activityId, rating }).success)
  for (const rating of [0, 11, 1.5, "5"]) assert.equal(RatingInput.safeParse({ activityId, rating }).success, false)
})
