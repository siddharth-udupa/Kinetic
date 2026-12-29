import type { z } from "@repo/validation"
import { type NextRequest, NextResponse } from "next/server"
import { auth } from "@/lib/auth"
import { checkPageAccount } from "@/lib/page-account"

export async function profileOwner(request: Request) {
  const session = await auth.api.getSession({ headers: request.headers })
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
  return checkPageAccount(request, session.user.id) ?? session.user.id
}

export function privateJson(data: unknown) {
  return NextResponse.json(data, { headers: { "Cache-Control": "private, no-store" } })
}

export function profileRead<T>(schema: z.ZodType<T>, read: (owner: string, query: T) => Promise<unknown>) {
  return async (request: NextRequest) => {
    const owner = await profileOwner(request)
    if (typeof owner !== "string") return owner
    const query = schema.safeParse(Object.fromEntries(request.nextUrl.searchParams))
    if (!query.success) return NextResponse.json({ error: "Invalid profile filters" }, { status: 400 })
    const result = await read(owner, query.data)
    return result === null
      ? NextResponse.json({ error: "Not found" }, { status: 404 })
      : privateJson(result)
  }
}
