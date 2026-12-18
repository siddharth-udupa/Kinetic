import { getUserPreferences, listPlans } from "@repo/db"
import { distanceUnitLabel, metersToDistance } from "@repo/units"
import { headers } from "next/headers"
import Link from "next/link"
import { redirect } from "next/navigation"
import { auth } from "@/lib/auth"
import DeleteRoute from "@/components/map/editor/DeleteRoute"

export default async function MyRoutes({ searchParams }: { searchParams: Promise<{ page?: string }> }) {
  const session = await auth.api.getSession({ headers: await headers() })
  if (!session) redirect("/auth")
  const page = Math.min(10000, Math.max(0, Number.parseInt((await searchParams).page ?? "0", 10) || 0))
  const [rows, prefs] = await Promise.all([listPlans(session.user.id, page), getUserPreferences(session.user.id)])
  const unit = prefs?.distanceUnit ?? "metric"
  return <main className="mx-auto w-full max-w-3xl px-5 py-10 text-ink">
    <Link href="/maps" className="text-sm text-ink-secondary">‹ Maps</Link>
    <div className="my-6 flex items-center justify-between gap-3">
      <h1 className="text-2xl font-bold">My routes</h1>
      <Link href="/maps/routes/new" className="rounded-xl bg-accent px-4 py-3 text-sm font-semibold text-on-accent">Create a route</Link>
    </div>
    {!rows.length && <p className="text-ink-secondary">Your private routes appear here when you save them.</p>}
    {rows.slice(0, 20).map(row => <div key={row.id} className="flex items-center border-t border-line py-3">
      <Link href={`/maps/routes/${row.id}`} className="min-w-0 flex-1 py-2">
        <h2 className="truncate font-semibold">{row.name}</h2>
        <p className="text-sm text-ink-secondary">{metersToDistance(row.distance, unit)} {distanceUnitLabel(unit)} · {Math.ceil(row.duration / 60)} min</p>
      </Link>
      <DeleteRoute id={row.id} name={row.name} revision={row.revision} />
    </div>)}
    <nav className="flex gap-5 py-4 text-accent-text">
      {page > 0 && <Link href={`/maps/routes?page=${page - 1}`}>Previous</Link>}
      {rows.length > 20 && <Link href={`/maps/routes?page=${page + 1}`}>Next</Link>}
    </nav>
  </main>
}
