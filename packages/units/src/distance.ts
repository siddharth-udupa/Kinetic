import type { DistanceUnit } from "./types"

export function distanceUnitLabel(unit: DistanceUnit | undefined): "km" | "mi" {
  return unit === "imperial" ? "mi" : "km"
}

export function distanceToMeters(value: number, unit: DistanceUnit): number {
  switch (unit) {
    case "metric": return Math.round(value * 1000)
    case "imperial": return Math.round(value * 1609.344)
  }
}

export function metersToDistance(meters: number, unit: DistanceUnit, precision: 2 | 3 | 4 = 2): number {
  switch (unit) {
    case "metric": return Number((meters / 1000).toFixed(precision))
    case "imperial": return Number((meters / 1609.344).toFixed(precision))
  }
}
