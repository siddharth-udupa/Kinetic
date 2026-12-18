import { auth } from "@/lib/auth"
import { getActivitiesByUser, getUserPreferences } from "@repo/db"
import { decodePolyline } from "@repo/gpx"
import { SYSTEM_DEFAULTS } from "@repo/units"
import { ChevronLeft, ChevronRight, Plus, Route } from "lucide-react"
import { headers } from "next/headers"
import Link from "next/link"
import { redirect } from "next/navigation"
import ActivitySummary, { ActivityDate, measurements } from "./ActivitySummary"

const pageSize = 12

function RouteTrace({ encoded }: { encoded: string | null }) {
  const points = encoded ? decodePolyline(encoded) : []
  if (points.length < 2) return <Route aria-hidden className="size-6 text-ink-muted" />

  // Fit each track to the same frame, correcting longitude for latitude.
  const scale = Math.cos(points[0].lat * Math.PI / 180)
  let west = Infinity
  let east = -Infinity
  let north = -Infinity
  let south = Infinity
  for (const { lat, lng } of points) {
    west = Math.min(west, lng)
    east = Math.max(east, lng)
    north = Math.max(north, lat)
    south = Math.min(south, lat)
  }
  const width = (east - west) * scale
  const height = north - south
  const zoom = Math.min(72 / width, 44 / height)
  if (!Number.isFinite(zoom)) return <Route aria-hidden className="size-6 text-ink-muted" />
  const trace = points.map(({ lat, lng }) => {
    const x = 40 + ((lng - west) * scale - width / 2) * zoom
    const y = 26 + (north - lat - height / 2) * zoom
    return `${x.toFixed(1)},${y.toFixed(1)}`
  })
  return (
    <svg aria-hidden viewBox="0 0 80 52" className="w-full text-accent">
      <polyline points={trace.join(" ")} fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinejoin="round" strokeLinecap="round" />
    </svg>
  )
}

export default async function Activities({ searchParams }: {
  searchParams: Promise<{ page?: string }>
}) {
  const session = await auth.api.getSession({ headers: await headers() })
  if (!session) redirect("/auth")

  const page = Number((await searchParams).page ?? 1)
  if (!Number.isSafeInteger(page) || page < 1 || page > 2147483647 / pageSize) redirect("/activities")
  const [entries, preferences] = await Promise.all([
    getActivitiesByUser(session.user.id, pageSize + 1, (page - 1) * pageSize),
    getUserPreferences(session.user.id),
  ])
  if (!entries.length && page > 1) redirect("/activities")
  const units = preferences ?? SYSTEM_DEFAULTS.metric
  const latest = page === 1 ? entries[0] : null
  const history = entries.slice(latest ? 1 : 0, pageSize)

  return (
    <main className="mx-auto w-full max-w-300 px-4 py-7 pb-16 font-(family-name:--font-geist-sans) text-ink sm:px-8 sm:py-12">
      <header className="mb-7 flex flex-wrap items-center justify-between gap-4">
        <h1 className="text-3xl font-semibold tracking-tighter sm:text-5xl">My activities</h1>
        <Link href="/upload" className="flex min-h-11 items-center gap-1.5 rounded-full border border-line-strong bg-surface px-4 text-sm font-semibold hover:bg-surface-muted">
          <Plus size={18} aria-hidden /> Add activity
        </Link>
      </header>
      {latest && <ActivitySummary activity={latest} units={units} preview />}
      {!entries.length && (
        <section className="rounded-3xl border border-line bg-surface px-6 py-16 text-center">
          <Route className="mx-auto mb-5 size-10 text-accent" aria-hidden />
          <h2 className="text-2xl font-semibold tracking-tight">Log your first activity</h2>
          <p className="mt-3 text-ink-secondary">
            <Link className="text-accent-text underline" href="/upload?mode=file">Upload a GPX or FIT file</Link> or{" "}
            <Link className="text-accent-text underline" href="/upload?mode=manual">enter your activity manually</Link>.
          </p>
        </section>
      )}
      {history.length > 0 && (
        <section className="mt-10">
          <h2 className="mb-3 text-2xl font-semibold tracking-tight">Earlier activities</h2>
          <ul className="divide-y divide-line border-y border-line">
            {history.map(activity => {
              const { distance, time, gain } = measurements(activity, units)
              return (
                <li key={activity.activityId}>
                  <Link prefetch={false} href={`/activities/${activity.activityId}?page=${page}`}
                    className="group grid grid-cols-[4rem_1fr_auto] items-center gap-x-4 gap-y-3 py-5 hover:bg-surface md:grid-cols-[6rem_1fr_45%_auto] md:px-3">
                    <div className="grid place-items-center"><RouteTrace encoded={activity.encodedPolyline} /></div>
                    <div className="min-w-0">
                      <ActivityDate activity={activity} />
                      <h3 className="mt-1 wrap-anywhere text-lg font-semibold tracking-tight group-hover:underline">{activity.title}</h3>
                    </div>
                    <dl className="col-span-full row-start-2 grid grid-cols-3 gap-2 md:col-span-1 md:col-start-3 md:row-start-1 md:text-right">
                      {[["Distance", distance], ["Moving time", time], ["Gain", gain]].map(([name, value]) => (
                        <div key={name}>
                          <dt className="text-xs text-ink-secondary">{name}</dt>
                          <dd className="mt-1 wrap-anywhere text-sm font-semibold tabular-nums sm:text-base">{value}</dd>
                        </div>
                      ))}
                    </dl>
                    <ChevronRight aria-hidden size={18} className="text-ink-muted group-hover:text-accent" />
                  </Link>
                </li>
              )
            })}
          </ul>
        </section>
      )}
      {(page > 1 || entries.length > pageSize) && (
        <nav aria-label="Activity history" className="mt-5 flex items-center justify-between text-sm font-semibold">
          {page > 1 && <Link className="flex items-center gap-1 py-3" href={`/activities?page=${page - 1}`}><ChevronLeft size={16} />Newer activities</Link>}
          {entries.length > pageSize && <Link className="ml-auto flex items-center gap-1 py-3" href={`/activities?page=${page + 1}`}>Older activities<ChevronRight size={16} /></Link>}
        </nav>
      )}
    </main>
  )
}
