import { z } from "@repo/validation"
import { routeFeed } from "@/lib/route-feed"
import { failure, owner } from "../routing"

const cursor = z.object({
  updated: z.iso.datetime({ local: true, precision: 6 }).length(26),
  id: z.uuid(),
})

export async function GET(request: Request) {
  const userId = await owner(request)
  if (!userId) return failure("Sign in again.", 401)
  const after = cursor.safeParse(Object.fromEntries(new URL(request.url).searchParams))
  if (!after.success) return failure("Invalid route cursor.", 400)
  return Response.json(await routeFeed(userId, after.data), {
    headers: { "cache-control": "private, no-store" },
  })
}
