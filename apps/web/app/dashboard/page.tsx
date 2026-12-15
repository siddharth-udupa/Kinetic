import Link from "next/link"
import { distanceUnitLabel, metersToDistance } from "@repo/units"
import ActivityFeed from "@/components/ActivityFeed"
import { auth } from "@/lib/auth"
import { createUserPreferences, getActivitiesByUser, getUserPreferences } from "@repo/db"
import { headers } from "next/headers"
import { redirect } from "next/navigation"


export default async function Dashboard() {
  const session = await auth.api.getSession({
    headers: await headers(),
    // The feed renders the session user's avatar. Read it from the database
    // rather than the cookie cache, which can predate the avatar being set.
    query: { disableCookieCache: true },
  })
  if (!session) {
    redirect("/auth")
  }

  const { id: userId, name: userName, image: userImage } = session.user

  const initialActivities = await getActivitiesByUser(userId, 5, 0)
  let userPreferences = await getUserPreferences(userId)

  if (!userPreferences) {
    userPreferences = await createUserPreferences(userId)
  }

  const unit = userPreferences.distanceUnit
  const longest = Math.max(1, ...(initialActivities ?? []).map(activity => activity.distance))

  return (
    <main className="mx-auto w-full max-w-6xl px-4 py-7 font-(family-name:--font-geist-sans) text-ink sm:px-8 sm:py-12">
      <header className="mb-6 flex flex-wrap items-center justify-between gap-4">
        <h1 className="text-4xl font-bold tracking-[-0.055em] sm:text-5xl">Your feed</h1>
        <Link href="/upload" className="rounded-full bg-ink px-5 py-3 text-sm font-semibold text-surface hover:bg-ink-secondary focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-accent">Log activity</Link>
      </header>
      <div className="grid items-start gap-8 lg:grid-cols-[minmax(0,1fr)_19rem] lg:gap-12">
        <aside className="flex flex-wrap gap-5 text-sm font-semibold lg:sticky lg:top-24 lg:col-start-2 lg:row-start-1 lg:block">
          {initialActivities && initialActivities.length > 0 && (
            <section className="mb-6 hidden lg:block">
              <h2 className="mb-4 text-xl font-bold tracking-tight">Recent distances</h2>
              {initialActivities.map(activity => (
                <Link key={activity.activityId} href={`/activities/${activity.activityId}`}
                  className="block py-2 hover:text-accent-text focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-accent">
                  <span className="flex justify-between gap-3">
                    <span className="truncate">{activity.title || activity.type}</span>
                    <span className="shrink-0 font-medium tabular-nums">{metersToDistance(activity.distance, unit)} {distanceUnitLabel(unit)}</span>
                  </span>
                  <span className="mt-2 block h-1.5 overflow-hidden rounded-full bg-line">
                    <span className="block h-full rounded-full bg-accent" style={{ width: `${100 * activity.distance / longest}%` }} />
                  </span>
                </Link>
              ))}
            </section>
          )}
          <Link href="/activities" className="block text-accent-text hover:underline lg:border-t lg:border-line lg:py-4 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-accent">All activities</Link>
          <Link href="/maps?planner=1" className="block text-accent-text hover:underline lg:border-t lg:border-line lg:py-4 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-accent">Plan a loop</Link>
        </aside>
        <div className="min-w-0 lg:col-start-1 lg:row-start-1">
          {initialActivities ? (
            <ActivityFeed initialActivities={initialActivities} userPreferences={userPreferences} userName={userName} userImage={userImage} />
          ) : <p>Couldn’t load your feed. Refresh the page to try again.</p>}
        </div>
      </div>
    </main>
  )
}
