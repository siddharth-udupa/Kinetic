import type { z } from "@repo/validation"
import { type NextRequest, NextResponse } from "next/server"
import { auth } from "@/lib/auth"
import { checkPageAccount } from "@/lib/page-account"
import { readLimitedBody } from "@repo/validation/read-json"

export async function profileOwner(request: Request) {
  const session = await auth.api.getSession({ headers: request.headers })
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
  return checkPageAccount(request, session.user.id) ?? session.user.id
}

export function privateJson(data: unknown) {
  return NextResponse.json(data, { headers: { "Cache-Control": "private, no-store" } })
}

function profileResult(result: unknown) {
  if (result instanceof NextResponse) return result
  return result === null
    ? NextResponse.json({ error: "Not found" }, { status: 404 })
    : privateJson(result)
}

// Drizzle error messages and causes can include bound profile and image data.
// Keep expected API responses intact and give Next only a safe server error.
async function profileOperation(operation: () => Promise<unknown>) {
  try {
    return profileResult(await operation())
  } catch {
    throw new Error("Profile operation failed")
  }
}

export function profileRead<T>(schema: z.ZodType<T>, read: (owner: string, query: T) => Promise<unknown>) {
  return async (request: NextRequest) => {
    const owner = await profileOwner(request)
    if (typeof owner !== "string") return owner
    const query = schema.safeParse(Object.fromEntries(request.nextUrl.searchParams))
    if (!query.success) return NextResponse.json({ error: "Invalid profile filters" }, { status: 400 })
    return profileOperation(() => read(owner, query.data))
  }
}

export function profileWrite<T>(
  schema: z.ZodType<T>, write: (owner: string, input: T) => Promise<unknown>, limit = 8192,
) {
  return async (request: NextRequest) => {
    const owner = await profileOwner(request)
    if (typeof owner !== "string") return owner
    const text = await readLimitedBody(request, limit)
    if (text === null) return NextResponse.json({ error: "Request too large" }, { status: 413 })
    let body: unknown
    try {
      body = JSON.parse(text)
    } catch (error) {
      if (!(error instanceof SyntaxError)) throw error
    }
    const input = schema.safeParse(body)
    if (!input.success) return NextResponse.json({ error: "Check your entries and try again." }, { status: 400 })
    return profileOperation(() => write(owner, input.data))
  }
}
