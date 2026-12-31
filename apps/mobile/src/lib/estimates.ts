import type { RecentRun } from "@repo/types"
import type { PaceUnit } from "@repo/units"
import { shiftDay } from "./progress"

export function paceSeconds(minutes: string, seconds: string) {
  if (!/^\d{1,2}$/.test(minutes) || !/^\d{0,2}$/.test(seconds) || Number(seconds) > 59) return null
  const value = Number(minutes) * 60 + Number(seconds)
  return value > 0 ? value : null
}

export function finishTime(pace: number, unit: PaceUnit, distance: number) {
  return Math.round(pace * distance / (unit === "min/km" ? 1000 : 1609.344))
}

// The API returns one clean effort per day per event, newest first. At every
// backtest date, use only the three efforts that were already known then.
export function runningEstimate(rows: RecentRun[], distance: number, today: string) {
  const cutoff = shiftDay(today, -89)
  const recent = rows.filter(row => row.distance === distance && row.date >= cutoff && row.date <= today)
  if (recent.length < 5 || recent[0].date < shiftDay(today, -27)) return null
  const median = (index: number) => recent.slice(index, index + 3)
    .map(row => row.duration).sort((a, b) => a - b)[1]
  const duration = median(0)
  const errors = recent.slice(0, -3).map((row, i) => Math.abs(row.duration - median(i + 1)))
  const error = Math.round(errors.reduce((sum, value) => sum + value, 0) / errors.length)
  return { distance, duration, change: duration - median(1), error, checks: errors.length,
    lower: Math.max(1, duration - error), upper: duration + error, inputs: recent }
}

export type RunningEstimate = NonNullable<ReturnType<typeof runningEstimate>>
