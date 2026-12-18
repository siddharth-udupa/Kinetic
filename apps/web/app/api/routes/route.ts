import { deletePlan, listPlans, readPlan, writePlan } from "@repo/db"
import { PlanSchema, z } from "@repo/validation"
import { activityFor, estimatedSeconds } from "@/lib/route-activity"
import { failure, owner, readJson, routeDraft } from "./routing"
import { isDeepStrictEqual } from "node:util"

const identity = z.object({ id: z.string().uuid(), revision: z.number().int().nonnegative() })
const save = identity.extend({ name: z.string().trim().min(1).max(100), snapshot: PlanSchema })

export async function GET(request: Request) {
  const userId = await owner(request)
  if (!userId) return failure("Sign in again.", 401)
  const params = new URL(request.url).searchParams
  const id = params.get("id")
  if (id) {
    const row = z.string().uuid().safeParse(id).success && await readPlan(userId, id)
    return row ? Response.json(row) : failure("Route not found.", 404)
  }
  const page = z.coerce.number().int().min(0).max(10000).safeParse(params.get("page"))
  if (!page.success) return failure("Invalid page.", 400)
  const rows = await listPlans(userId, page.data)
  return Response.json({ routes: rows.slice(0, 20), more: rows.length > 20 })
}

export async function POST(request: Request) {
  const userId = await owner(request)
  if (!userId) return failure("Sign in again.", 401)
  const parsed = save.safeParse(await readJson(request, 1_100_000))
  if (!parsed.success) return failure("Check your name and route.", 400)
  const { id, revision, snapshot, name } = parsed.data
  // An activity-only update can reuse the owner's verified route, even offline
  // from the engine. Never trust geometry supplied by the client.
  const existing = revision > 0 ? await readPlan(userId, id) : undefined
  const saved = existing && PlanSchema.parse(existing.snapshot)
  const result = saved && isDeepStrictEqual(saved.draft, snapshot.draft)
    ? saved.result : await routeDraft(snapshot.draft, request)
  if (result instanceof Response) return result
  if (!isDeepStrictEqual(snapshot.result, result)) {
    return Response.json({ result, error: "The route changed. Review it and save again." }, { status: 409 })
  }
  const row = await writePlan(userId, id, revision, {
    name, snapshot: { ...snapshot, result }, distance: result.distance,
    duration: estimatedSeconds(snapshot.activity ?? activityFor(snapshot.draft), snapshot.draft, result),
  }) ?? await readPlan(userId, id)
  if (!row || row.name !== name || !isDeepStrictEqual(row.snapshot, snapshot)) {
    return failure("This route changed elsewhere. Reload it or save a copy.", 409)
  }
  return Response.json({ id, revision: row.revision })
}

export async function DELETE(request: Request) {
  const userId = await owner(request)
  if (!userId) return failure("Sign in again.", 401)
  const parsed = identity.safeParse(await readJson(request))
  if (!parsed.success) return failure("Invalid route.", 400)
  const { id, revision } = parsed.data
  return await deletePlan(userId, id, revision) ? new Response(null, { status: 204 })
    : failure("Route changed or removed. Reload the list.", 409)
}
