import ActivityChartWrapper from "@/components/charts/ActivityChartWrapper"
import MapView from "@/components/map/Map"
import { auth } from "@/lib/auth"
import { getActivityDetails } from "@repo/db"
import { distanceUnitLabel, formatDurationShort, formatPace, metersToDistance, metersToElevation, SYSTEM_DEFAULTS } from "@repo/units"
import { headers } from "next/headers"
import Image from "next/image"
import Link from "next/link"
import { redirect, notFound } from "next/navigation"
import { User } from "lucide-react"


export default async function Activity({ params }: { params: Promise<{ id: string }> }) {

  const session = await auth.api.getSession({
    headers: await headers()
  })
  if (!session) {
    redirect("/auth")
  }

  const { id: activityId } = await params

  const data = await getActivityDetails(activityId, session.user.id)
  if (!data) {
    notFound()
  }

  const stream = data.streams[0]
  const preferences = data.user.preferences ?? SYSTEM_DEFAULTS.metric
  const distance = metersToDistance(data.distance, preferences.distanceUnit)
  const elevationGain = metersToElevation(data.elevationGain, preferences.elevationUnit)
  const elevationLoss = metersToElevation(data.elevationLoss, preferences.elevationUnit)
  const duration = formatDurationShort(data.duration)
  const pace = formatPace(data.duration, data.distance, preferences.paceUnit)

  const elapsedTime = duration

  const elevationUnit = preferences.elevationUnit === "meters" ? "m" : "ft"

  return (
    <div className="min-h-screen bg-surface text-ink pb-20">
      <div className="max-w-300 mx-auto mt-4 flex flex-col gap-4 px-4 lg:mt-10 lg:flex-row lg:gap-8">

        <div className="flex flex-col lg:w-46 lg:shrink-0">
          {/* Inactive links use ink-secondary so the hover step to ink stays visible. */}
          <nav aria-label="Activity" className="flex flex-wrap items-center gap-x-4 lg:flex-col lg:items-stretch lg:gap-0">
            <Link
              href={`/activities/${activityId}`}
              aria-current="page"
              className="border-b-4 border-accent px-1 py-2 text-sm font-bold text-ink lg:border-b-0 lg:border-l-4 lg:pl-4">Overview
            </Link>
            <Link
              href={`/activities/${activityId}/analysis`}
              className="py-3 text-sm text-ink-secondary hover:text-ink lg:pl-5">Analysis
            </Link>

            <div className="hidden border-t border-line my-1 lg:block"></div>
            <Link
              href={`/activities/${activityId}/segments`}
              className="py-3 text-sm text-ink-secondary hover:text-ink lg:pl-5">Segments
            </Link>

            <div className="hidden border-t border-line my-1 lg:block"></div>
            <Link
              href={`/activities/${activityId}/best-efforts`}
              className="py-3 text-sm text-ink-secondary hover:text-ink lg:pl-5">Best Efforts
            </Link>
          </nav>

        </div>

        <div className="min-w-0 flex-1 bg-surface border border-line shadow-sm mb-10">

          <div className="bg-surface-muted-hover border-b border-line px-4 py-3 sm:px-6">
            <h1 className="min-w-0 wrap-anywhere text-xl text-ink"> {data.user.name} - {data.type}</h1>
          </div>

          <div className="p-4 sm:p-6">

            <div className="flex flex-col gap-6 xl:flex-row">

              <div className="flex min-w-0 flex-1 gap-4">
                <div className="size-16 shrink-0 rounded-full overflow-hidden flex items-center justify-center border border-line bg-surface-muted sm:size-28">
                  {session.user.image ? (
                    <Image
                      width={112}
                      height={112}
                      loading={"eager"}
                      src={session.user.image}
                      alt="Profile"
                    />
                  ) : (
                    <User className="size-12 text-ink-muted" aria-hidden="true" />
                  )}
                </div>

                <div className="min-w-0">
                  <div className="text-[13px] text-ink-muted mb-1">
                    {data.createdAt.toDateString()}
                  </div>
                  <h2 className="wrap-anywhere text-[28px] font-bold text-ink mb-3 tracking-tight">{data.title}</h2>
                  {data.description && (
                    <p className="whitespace-pre-wrap wrap-anywhere text-sm text-ink-secondary">{data.description}</p>
                  )}
                </div>
              </div>

              <div className="w-full xl:w-80 xl:shrink-0">
                <div className="mb-4 flex flex-wrap justify-between gap-x-4 gap-y-3">
                  <div>
                    <div className="flex items-baseline gap-1">
                      <span className="text-[28px] font-light leading-none">{distance}</span>
                      <span className="text-sm text-ink-secondary">{distanceUnitLabel(preferences.distanceUnit)}</span>
                    </div>
                    <div className="text-xs text-ink-muted mt-1">Distance</div>
                  </div>
                  <div>
                    <div className="text-[28px] font-light leading-none">{duration}</div>
                    <div className="text-xs text-ink-muted mt-1">Moving Time</div>
                  </div>
                  <div>
                    <div className="flex items-baseline gap-1">
                      <span className="text-[28px] font-light leading-none">{pace}</span>
                    </div>
                    <div className="text-xs text-ink-muted mt-1">Pace</div>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-y-2 gap-x-4 text-[13px] border-t border-line-muted pt-3">
                  <div className="flex gap-2">
                    <span className="text-ink-muted w-24">Elevation Gain</span>
                    <span className="font-semibold">{elevationGain}  {elevationUnit}</span>
                  </div>
                  <div className="flex gap-2">
                    <span className="text-ink-muted w-24">Elevation Loss</span>
                    <span className="font-semibold">{elevationLoss} {elevationUnit}</span>
                  </div>
                  <div className="flex gap-2">
                    <span className="text-ink-muted w-16">Calories</span>
                    <span className="font-semibold">-</span>
                  </div>
                  <div className="flex gap-2">
                    <span className="text-ink-muted w-24">Elapsed Time</span>
                    <span className="font-semibold">{elapsedTime}</span>
                  </div>
                </div>


              </div>
            </div>

            <div className="border-t border-line my-6"></div>

            {
              data.encodedPolyline &&
              <div className="w-full h-100">
                <MapView encodedPolyline={data.encodedPolyline} isChangeable={true} />
              </div>
            }

          </div>

          <div className="mx-4 sm:mx-6">
            {stream && (
              <>
                <div className="border-t border-line my-6"></div>
                <ActivityChartWrapper
                  distanceData={stream.distanceData}
                  altitudeData={stream.altitudeData}
                  distanceUnit={preferences.distanceUnit}
                  elevationUnit={preferences.elevationUnit}
                />
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  )
}
