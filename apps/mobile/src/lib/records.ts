import type { PersonalRecord, PreferencesType } from "@repo/types"
import { formatDurationShort } from "@repo/units"
import { distanceLabel, formatGain, type SportFilter } from "./progress"

export function eventName(distance: number) {
  if (distance === 42195) return "Marathon"
  if (distance === 21098) return "Half marathon"
  return distance % 1000 ? `${distance} m` : `${distance / 1000}K`
}

export function recordLabel(item: PersonalRecord) {
  if (item.kind === "longest") return `Longest ${item.type}`
  if (item.kind === "climb") return "Most climbing"
  return eventName(item.distance)
}

export function recordValue({ value, kind }: PersonalRecord, preferences: PreferencesType) {
  if (kind === "timed") return formatDurationShort(value)
  if (kind === "longest") return distanceLabel(value, preferences.distanceUnit)
  return formatGain(value, preferences)
}

export function recordHighlights(rows: PersonalRecord[], sport: SportFilter) {
  const eligible = rows.filter(row => sport === "all" || row.type === sport)
  const event = eligible.find(row => row.type === "run" && row.kind === "timed" && row.distance === 5000)
    ?? eligible.find(row => row.kind === "timed" && row.distance === 5000)
    ?? eligible.find(row => row.kind === "timed")
    ?? eligible[0]
  if (!event) return []
  const ranked = eligible.filter(row =>
    row.type === event.type && row.kind === event.kind && row.distance === event.distance)
  const second = ranked[1] ?? eligible.find(row => row.type === event.type && row !== event && row.rank === 1)
  return second ? [event, second] : [event]
}
