import type { WeeklyGoal } from "@repo/types"
import { distanceToMeters, type DistanceUnit, metersToDistance } from "@repo/units"
import { countLabel, distanceLabel, formatTime, type ProgressWeek, type SportFilter } from "./progress"

export type GoalMetric = WeeklyGoal["metric"]

export function activeGoal(goals: WeeklyGoal[], sport: SportFilter, monday: string) {
  // Schedules are newest first, including next Monday's changes. A zero
  // intentionally stops the previous target from rolling forward.
  const goal = goals.find(row => row.sport === sport && row.week <= monday)
  return goal?.target ? goal : undefined
}

export function goalValue(metric: GoalMetric, target: number, unit: DistanceUnit) {
  if (!target) return ""
  if (metric === "distance") return String(metersToDistance(target, unit))
  if (metric === "duration") return String(target / 60)
  return String(target)
}

export function parseGoal(metric: GoalMetric, value: string, unit: DistanceUnit) {
  const text = value.trim().replace(",", ".")
  if (metric === "distance") {
    if (!/^\d+(\.\d{1,2})?$/.test(text)) return null
    const metres = distanceToMeters(Number(text), unit)
    return metres > 0 && metres <= 10_000_000 ? metres : null
  }
  if (!/^\d+$/.test(text) || Number(text) <= 0) return null
  if (metric === "duration") return Number(text) <= 10080 ? Number(text) * 60 : null
  return Number(text) <= 1000 ? Number(text) : null
}

export function goalProgress(goal: WeeklyGoal, week: ProgressWeek, unit: DistanceUnit) {
  const { metric, target, sport } = goal
  const actual = week[metric]
  const remaining = Math.max(0, target - actual)
  const format = (amount: number) => metric === "duration" ? formatTime(amount)
    : metric === "distance" ? distanceLabel(amount, unit) : countLabel(amount, sport)
  return {
    actual, remaining,
    fraction: Math.min(1, actual / target),
    label: `${metric === "count" ? actual : format(actual)} of ${format(target)}`,
    status: remaining ? `${format(remaining)} left` : "Goal reached",
    incomplete: metric === "duration" && week.timed < week.count,
  }
}

export function effortPoints(week: ProgressWeek) {
  return week.rated ? Math.max(1, Math.round(week.effortSeconds / 60)) : null
}
