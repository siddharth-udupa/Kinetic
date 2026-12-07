import type { SpeedUnit } from "./types"

/** Exact: one mile is 1609.344 m, so 1 mph = 0.44704 m/s. Using the rounded
 *  2.23694 divisor made a 30 mph ride come out ~0.0008 m/s too fast. */
const MPH_TO_MPS = 0.44704

export function speedToMps(value: number, unit: SpeedUnit): number {
  switch (unit) {
    case "km/h": return value / 3.6
    case "mph":  return value * MPH_TO_MPS
    case "m/s":  return value
  }
}

export function mpsToSpeed(mps: number, unit: SpeedUnit): number {
  switch (unit) {
    case "km/h": return Number((mps * 3.6).toFixed(2))
    case "mph":  return Number((mps / MPH_TO_MPS).toFixed(2))
    case "m/s":  return Number(mps.toFixed(2))
  }
}