import type { PaceUnit } from "./types"

export function computePace(durationSec: number, distanceMeters: number, unit: PaceUnit): number {
  if (distanceMeters <= 0) return 0

  const minutes = durationSec / 60

  switch (unit) {
    case "min/km": return Number((minutes / (distanceMeters / 1000)).toFixed(2))
    case "min/mi": return Number((minutes / (distanceMeters / 1609.344)).toFixed(2))
  }
}

export function formatPace(durationSec: number, distanceMeters: number, unit: PaceUnit): string {
  const label = unit === "min/km" ? "/km" : "/mi"
  if (distanceMeters <= 0) return `0:00 ${label}`

  const metersPerUnit = unit === "min/km" ? 1000 : 1609.344
  const paceSeconds = Math.round(durationSec * metersPerUnit / distanceMeters)
  const mins = Math.floor(paceSeconds / 60)
  const secs = paceSeconds % 60

  return `${mins}:${secs.toString().padStart(2, "0")} ${label}`
}
