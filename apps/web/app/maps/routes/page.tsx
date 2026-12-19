import { getUserPreferences } from "@repo/db"
import { routeFeed } from "@/lib/route-feed"
import { headers } from "next/headers"
import Link from "next/link"
import { redirect } from "next/navigation"
import { auth } from "@/lib/auth"
import RouteFeed from "@/components/map/RouteFeed"

export default async function MyRoutes() {
  const session = await auth.api.getSession({ headers: await headers() })
  if (!session) redirect("/auth")
  const [initial, prefs] = await Promise.all([
    routeFeed(session.user.id), getUserPreferences(session.user.id),
  ])
  const unit = prefs?.distanceUnit ?? "metric"
  return <main className="mx-auto w-full max-w-3xl px-5 py-10 text-ink">
    <Link href="/maps" className="text-sm text-ink-secondary">‹ Maps</Link>
    <div className="my-6 flex items-center justify-between gap-3">
      <h1 className="text-2xl font-bold">My routes</h1>
      <Link href="/maps/routes/new" className="rounded-xl bg-accent px-4 py-3 text-sm font-semibold text-on-accent">Create a route</Link>
    </div>
    <RouteFeed key={session.user.id} accountId={session.user.id} initial={initial} unit={unit} />
  </main>
}
