import ActivityChartWrapper from "@/components/charts/ActivityChartWrapper"
import { auth } from "@/lib/auth"
import { getActivityDetails } from "@repo/db"
import { formatDateAndTime, SYSTEM_DEFAULTS } from "@repo/units"
import { z } from "@repo/validation"
import { ChevronLeft, User } from "lucide-react"
import { headers } from "next/headers"
import Image from "next/image"
import Link from "next/link"
import { notFound, redirect } from "next/navigation"
import ActivitySummary from "../ActivitySummary"

export default async function Activity({ params, searchParams }: {
  params: Promise<{ id: string }>
  searchParams: Promise<{ page?: string }>
}) {
  const session = await auth.api.getSession({ headers: await headers() })
  if (!session) redirect("/auth")

  const { id } = await params
  if (!z.uuid().safeParse(id).success) notFound()
  const activity = await getActivityDetails(id, session.user.id)
  if (!activity) notFound()

  const page = Number((await searchParams).page)
  const back = Number.isSafeInteger(page) && page > 1 ? `/activities?page=${page}` : "/activities"
  const stream = activity.streams[0]
  const units = activity.user.preferences ?? SYSTEM_DEFAULTS.metric
  const logged = formatDateAndTime(activity.createdAt, activity.user.preferences?.timeFormat)

  return (
    <main className="mx-auto w-full max-w-300 px-4 pb-16 pt-5 font-(family-name:--font-geist-sans) text-ink sm:px-8 sm:pt-8">
      <Link href={back} className="mb-4 flex min-h-11 w-fit items-center gap-1 text-sm font-medium text-ink-secondary hover:text-ink">
        <ChevronLeft size={17} aria-hidden /> My activities
      </Link>
      <ActivitySummary activity={activity} units={units} />
      <div className="mt-8 flex flex-col gap-8 lg:flex-row">
        <section className="min-w-0 flex-1">
          <div className="flex items-center gap-3">
            {activity.user.image ? (
              <Image className="size-11 rounded-full object-cover" width={44} height={44} src={activity.user.image} alt="" />
            ) : (
              <User className="size-11 shrink-0 rounded-full bg-surface-muted p-2 text-ink-secondary" aria-hidden />
            )}
            <div className="min-w-0">
              <h2 className="wrap-anywhere font-semibold">{activity.user.name}</h2>
              <p className="text-sm text-ink-secondary">Logged {logged.date} at {logged.time}</p>
            </div>
          </div>
          {activity.description && (
            <p className="mt-5 max-w-prose whitespace-pre-wrap wrap-anywhere leading-relaxed text-ink-secondary">{activity.description}</p>
          )}
        </section>
        {stream?.distanceData.length > 0 && stream.altitudeData.length > 0 && (
          <section className="min-w-0 lg:w-3/5">
            <h2 className="mb-5 text-xl font-semibold tracking-tight">Elevation profile</h2>
            <ActivityChartWrapper
              distanceData={stream.distanceData}
              altitudeData={stream.altitudeData}
              distanceUnit={units.distanceUnit}
              elevationUnit={units.elevationUnit}
            />
          </section>
        )}
      </div>
    </main>
  )
}
