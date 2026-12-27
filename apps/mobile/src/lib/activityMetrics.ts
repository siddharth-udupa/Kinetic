import type { ActivityDetailsType } from "@repo/types"
import {
  type DistanceUnit,
  distanceUnitLabel,
  formatDurationShort,
  formatPace,
  metersToDistance,
  metersToElevation,
  mpsToSpeed,
} from "@repo/units"

// Pick units from the total so the summary and every point on the axis agree.
export function activityDistance(meters: number, unit: DistanceUnit, total = meters) {
  if (total < 1000) {
    return unit === "imperial"
      ? { distance: String(metersToElevation(meters, "feet")), distanceUnit: "ft" }
      : { distance: String(Math.round(meters)), distanceUnit: "m" }
  }
  return { distance: metersToDistance(meters, unit).toFixed(2), distanceUnit: distanceUnitLabel(unit) }
}

export function activityMetrics(data: ActivityDetailsType) {
  const {
    distanceUnit = "metric",
    elevationUnit = "meters",
    speedUnit = "km/h",
    paceUnit = "min/km",
  } = data.user.preferences ?? {}
  const speed = (mps: number | null) => mps == null
    ? "—"
    : `${mpsToSpeed(mps, speedUnit).toFixed(speedUnit === "m/s" ? 2 : 1)} ${speedUnit}`
  const moving = data.duration > 0 && data.distance > 0
  const avgSpeed = { label: "Avg speed", value: speed(moving ? data.distance / data.duration : null) }
  const avgPace = { label: "Avg pace", value: moving ? formatPace(data.duration, data.distance, paceUnit) : "—" }
  const elevation = (meters: number) => `${metersToElevation(meters, elevationUnit)} ${elevationUnit === "feet" ? "ft" : "m"}`

  return {
    ...activityDistance(data.distance, distanceUnit),
    duration: formatDurationShort(data.duration),
    primary: data.type === "ride" ? avgSpeed : avgPace,
    secondary: data.type === "ride" ? avgPace : avgSpeed,
    maxSpeed: speed(data.maxSpeedMps),
    gain: elevation(data.elevationGain),
    loss: elevation(data.elevationLoss),
  }
}

export type ActivityMetrics = ReturnType<typeof activityMetrics>
