import type { ActivityTypes, PreferencesType, ProfileProgress } from "@repo/types"
import { distanceUnitLabel, metersToDistance, metersToElevation, type DistanceUnit } from "@repo/units"

export type SportFilter = ActivityTypes | "all"
export type HistoryFilter = { sport: SportFilter, week?: string, day?: string }
export const allHistory: HistoryFilter = { sport: "all" }

export function shiftDay(day: string, offset: number) {
  // These are calendar keys, never instants in the phone's time zone.
  const date = new Date(`${day}T00:00:00Z`)
  date.setUTCDate(date.getUTCDate() + offset)
  return date.toISOString().slice(0, 10)
}

const months = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"]
export const weekdays = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"]

export function monthName(day: string) {
  return months[Number(day.slice(5, 7)) - 1]
}

export function dayLabel(day: string) {
  return `${Number(day.slice(8))} ${monthName(day)} ${day.slice(0, 4)}`
}

export function weekLabel(monday: string) {
  const end = shiftDay(monday, 6)
  const start = monday.slice(0, 4) !== end.slice(0, 4) ? dayLabel(monday)
    : monday.slice(5, 7) !== end.slice(5, 7) ? `${Number(monday.slice(8))} ${monthName(monday)}`
    : Number(monday.slice(8))
  return `${start}–${dayLabel(end)}`
}

export function countLabel(count: number, sport: SportFilter = "all") {
  const noun = sport === "all" ? count === 1 ? "activity" : "activities" : count === 1 ? sport : `${sport}s`
  return `${count} ${noun}`
}

export function distanceLabel(metres: number, unit: DistanceUnit) {
  const value = metersToDistance(metres, unit)
  return `${metres > 0 && !value ? "<0.01" : value} ${distanceUnitLabel(unit)}`
}

export function formatGain(metres: number, preferences: PreferencesType) {
  const unit = preferences.elevationUnit
  return `${metersToElevation(metres, unit)} ${unit === "feet" ? "ft" : "m"}`
}

export function formatTime(seconds: number) {
  const hours = Math.floor(seconds / 3600)
  const minutes = Math.floor(seconds % 3600 / 60)
  return [hours && `${hours}h`, minutes && `${minutes}m`, seconds % 60 && `${seconds % 60}s`]
    .filter(Boolean).join(" ") || "0s"
}

function emptyTotals() {
  return { count: 0, timed: 0, distance: 0, duration: 0, gain: 0, rated: 0, effortSeconds: 0 }
}

type Totals = ReturnType<typeof emptyTotals>
function add(target: Totals, group: Totals) {
  target.count += group.count
  target.timed += group.timed
  target.distance += group.distance
  target.duration += group.duration
  target.gain += group.gain
  target.rated += group.rated ?? 0
  target.effortSeconds += group.effortSeconds ?? 0
}

export function progressCalendar(data: ProfileProgress, sport: SportFilter) {
  const groups = new Map<string, Totals>()
  for (const row of data.groups) {
    if (sport !== "all" && sport !== row.type) continue
    const day = groups.get(row.date) ?? emptyTotals()
    add(day, row)
    groups.set(row.date, day)
  }
  return Array.from({ length: 12 }, (_, index) => {
    const monday = shiftDay(data.firstMonday, index * 7)
    const totals = emptyTotals()
    const days = weekdays.map((weekday, dayIndex) => {
      const date = shiftDay(monday, dayIndex)
      const day = groups.get(date) ?? emptyTotals()
      add(totals, day)
      return { ...day, weekday, date }
    })
    return { ...totals, monday, days, activeDays: days.filter(day => day.count > 0).length }
  })
}

export type ProgressWeek = ReturnType<typeof progressCalendar>[number]

export function chartCeiling(peak: number) {
  if (peak <= 0) return 1
  const scale = 10 ** Math.floor(Math.log10(peak))
  return Number((Math.ceil(peak / scale * 2) * scale / 2).toPrecision(3))
}

export function nearestWeek(x: number, width: number) {
  return Math.min(11, Math.max(0, Math.round(x / Math.max(1, width) * 11)))
}

export function historyParams({ sport, week, day }: HistoryFilter, query: string, timeZone: string) {
  const params = new URLSearchParams({ timeZone })
  if (sport !== "all") params.set("sport", sport)
  if (day) params.set("day", day)
  else if (week) params.set("week", week)
  if (query.trim()) params.set("q", query.trim())
  return params.toString()
}
