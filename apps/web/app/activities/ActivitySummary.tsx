import MapView from "@/components/map/Map"
import type { getActivitiesByUser } from "@repo/db"
import {
  distanceUnitLabel, formatDurationShort, formatPace, metersToDistance,
  metersToElevation, mpsToSpeed, type SYSTEM_DEFAULTS,
} from "@repo/units"
import { Bike, ChevronRight, Footprints, Mountain, Waves } from "lucide-react"
import Link from "next/link"

type Activity = Omit<Awaited<ReturnType<typeof getActivitiesByUser>>[number], "userName">
type Units = typeof SYSTEM_DEFAULTS.metric
const sports = { run: Footprints, walk: Footprints, ride: Bike, hike: Mountain, swim: Waves }

export function ActivityDate({ activity }: { activity: Activity }) {
  const date = activity.startTime ?? activity.createdAt
  const Icon = sports[activity.type]
  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-ink-secondary">
      <span className="flex items-center gap-1.5 font-semibold capitalize text-accent-text">
        <Icon size={17} aria-hidden />{activity.type}
      </span>
      <time dateTime={date.toISOString()}>
        {date.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" })}
      </time>
    </div>
  )
}

export function measurements(activity: Activity, units: Units) {
  const elevation = units.elevationUnit === "meters" ? "m" : "ft"
  return {
    distance: `${metersToDistance(activity.distance, units.distanceUnit).toFixed(2)} ${distanceUnitLabel(units.distanceUnit)}`,
    time: formatDurationShort(activity.duration),
    gain: `${metersToElevation(activity.elevationGain, units.elevationUnit)} ${elevation}`,
    loss: `${metersToElevation(activity.elevationLoss, units.elevationUnit)} ${elevation}`,
    pace: activity.distance > 0 ? formatPace(activity.duration, activity.distance, units.paceUnit) : "—",
  }
}

export default function ActivitySummary({ activity, units, preview = false }: {
  activity: Activity
  units: Units
  preview?: boolean
}) {
  const { distance, time, gain, loss, pace } = measurements(activity, units)
  const stats = [
    ["Distance", distance], ["Moving time", time], ["Avg. pace", pace], ["Elevation gain", gain],
  ]
  if (!preview) {
    stats.push(["Elevation loss", loss])
    const elapsed = activity.startTime && activity.endTime
      ? Math.round((activity.endTime.getTime() - activity.startTime.getTime()) / 1000)
      : null
    stats.push(["Elapsed time", elapsed !== null && elapsed >= activity.duration ? formatDurationShort(elapsed) : time])
    if (activity.maxSpeedMps != null) {
      stats.push(["Max speed", `${mpsToSpeed(activity.maxSpeedMps, units.speedUnit)} ${units.speedUnit}`])
    }
  }
  const Title = preview ? "h2" : "h1"
  const href = `/activities/${activity.activityId}`
  const map = activity.encodedPolyline
  return (
    <section className={`overflow-hidden rounded-3xl border border-line bg-surface ${map ? "grid lg:grid-cols-[2fr_3fr]" : ""}`}>
      <div className="flex min-w-0 flex-col justify-center gap-6 p-5 sm:p-8 xl:p-10">
        <div>
          <ActivityDate activity={activity} />
          <Title className="mt-3 wrap-anywhere text-3xl font-semibold leading-tight tracking-[-0.045em] sm:text-4xl">
            {preview ? <Link href={href} className="hover:underline">{activity.title}</Link> : activity.title}
          </Title>
          {activity.location && <p className="mt-2 wrap-anywhere text-sm text-ink-secondary">{activity.location}</p>}
        </div>
        <dl className={`grid grid-cols-2 gap-x-4 gap-y-5 border-t border-line pt-5 ${map ? "" : "md:grid-cols-4"}`}>
          {stats.map(([label, value]) => (
            <div key={label}>
              <dt className="text-sm text-ink-secondary">{label}</dt>
              <dd className="mt-1 wrap-anywhere text-xl font-semibold tracking-tight tabular-nums sm:text-2xl">{value}</dd>
            </div>
          ))}
        </dl>
        {preview && (
          <Link href={href} className="flex min-h-11 w-fit items-center gap-2 rounded-full bg-ink px-5 text-sm font-semibold text-surface hover:bg-ink-secondary">
            View activity <ChevronRight size={16} aria-hidden />
          </Link>
        )}
      </div>
      {map && (
        <div className="relative min-h-64 bg-surface-muted sm:min-h-80 lg:min-h-100">
          <div className="absolute inset-0">
            <MapView encodedPolyline={map} isStatic={preview} isChangeable={!preview} />
          </div>
          {preview && <Link href={href} aria-label={`View route for ${activity.title}`} className="absolute inset-0 focus-visible:outline-2 focus-visible:-outline-offset-4 focus-visible:outline-accent" />}
        </div>
      )}
    </section>
  )
}
