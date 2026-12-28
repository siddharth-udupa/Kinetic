import { distanceToMeters, durationToSeconds, elevationToMeters } from "@repo/units"
import type { ManualActivityInput } from "./zodSchema"

export function localMinute(date: Date) {
  return new Date(date.getTime() - date.getTimezoneOffset() * 60_000).toISOString().slice(0, 16)
}

export function numericInput(text: string, decimal: boolean) {
  const value = text.replace(",", ".")
  return (decimal ? /^\d*\.?\d*$/ : /^\d*$/).test(value) ? value : null
}

export const emptyEntry = {
  title: "", startTime: "", endTime: "",
  distance: "", hr: "", min: "", sec: "",
  elevationGain: "", elevationLoss: "",
}

export type Entry = typeof emptyEntry
export type Units = ManualActivityInput["metaData"]

// The stored measurements and duration are signed PostgreSQL integers.
const MAX_INT = 2_147_483_647

export function validateEntry(entry: Entry, units: Units, now: Date, incompleteStop = false) {
  const errors: Partial<Record<keyof Entry, string>> = {}
  const start = new Date(entry.startTime)
  const end = new Date(entry.endTime)
  if (!entry.title.trim()) errors.title = "Give your activity a title."
  if (!Number.isFinite(start.getTime()) || localMinute(start) !== entry.startTime) {
    errors.startTime = "Enter a valid start time."
  } else if (start > now) {
    errors.startTime = "Start time can’t be in the future."
  }
  if (incompleteStop || (entry.endTime && (!Number.isFinite(end.getTime()) || localMinute(end) !== entry.endTime))) {
    errors.endTime = "Enter a valid stop time."
  } else if (entry.endTime && end <= start) {
    errors.endTime = "Stop time must be after start time."
  }

  const distance = Number(entry.distance)
  const meters = distanceToMeters(distance, units.distanceUnit)
  if (!(meters > 0)) errors.distance = "Enter a distance greater than zero."
  else if (meters > MAX_INT) errors.distance = "Enter a shorter distance."

  const duration = { hr: Number(entry.hr), min: Number(entry.min), sec: Number(entry.sec) }
  const seconds = durationToSeconds(duration)
  if (seconds <= 0) errors.hr = "Enter a duration greater than zero."
  else if (seconds > MAX_INT) errors.hr = "Enter a shorter duration."
  else if (duration.min > 59) errors.min = "Minutes must be between 0 and 59."
  else if (duration.sec > 59) errors.sec = "Seconds must be between 0 and 59."

  const elevationGain = Number(entry.elevationGain)
  const elevationLoss = Number(entry.elevationLoss)
  if (!(elevationToMeters(elevationGain, units.elevUnitGain) <= MAX_INT)) {
    errors.elevationGain = "Enter a valid elevation gain."
  }
  if (!(elevationToMeters(elevationLoss, units.elevUnitLoss) <= MAX_INT)) {
    errors.elevationLoss = "Enter a valid elevation loss."
  }

  return { errors, start, end, distance, duration, elevationGain, elevationLoss }
}

export { formatUploadError } from "./formatUploadError"

export function gpxFileError(file: { name: string; size: number }) {
  if (!/\.gpx$/i.test(file.name)) return "Choose a file ending in .gpx."
  if (!file.size) return "This file is empty. Choose another GPX file."
  if (file.size > 10_000_000) return "Choose a GPX file of 10 MB or less."
  return ""
}

export function gpxTitle(name: string) {
  return name.replace(/\.gpx$/i, "").trim().slice(0, 100) || "GPX activity"
}
