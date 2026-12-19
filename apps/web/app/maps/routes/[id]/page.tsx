import { getUserPreferences, readPlan } from "@repo/db"
import { PlanSchema, z } from "@repo/validation"
import { headers } from "next/headers"
import { notFound, redirect } from "next/navigation"
import Editor from "@/components/map/editor/Editor"
import { auth } from "@/lib/auth"

export default async function RoutePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const session = await auth.api.getSession({ headers: await headers() })
  if (!session) redirect("/auth")
  if (id !== "new" && !z.string().uuid().safeParse(id).success) notFound()
  const userId = session.user.id
  const [prefs, row] = await Promise.all([
    getUserPreferences(userId), id === "new" ? undefined : readPlan(userId, id),
  ])
  if (!row && id !== "new") notFound()
  return <Editor key={`${userId}:${id}`} accountId={userId} unit={prefs?.distanceUnit ?? "metric"} saved={row && {
    id, name: row.name, revision: row.revision, ...PlanSchema.parse(row.snapshot),
  }} />
}
