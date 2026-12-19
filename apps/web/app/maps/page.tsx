import MapsScreen from "@/components/map/MapsScreen"
import { auth } from "@/lib/auth"
import { headers } from "next/headers"
import { redirect } from "next/navigation"

export default async function Maps({
  searchParams,
}: {
  searchParams: Promise<{ planner?: string }>
}) {
  /* The nav's "Loop builder" entry opens the panel directly; the map and the
     planner now live on this one page. The key makes a change of intent remount
     the screen, so the panel opens even when `/maps` is already mounted. */
  const { planner } = await searchParams
  const session = await auth.api.getSession({ headers: await headers() })
  if (!session) redirect("/auth")
  const wantsPlanner = planner === "1"
  return (
    <MapsScreen
      key={`${session.user.id}:${wantsPlanner}`}
      accountId={session.user.id}
      openPlanner={wantsPlanner}
    />
  )
}
