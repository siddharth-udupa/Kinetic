import { createHash } from "node:crypto"
import {
  CreateActivity,
  getActivitiesByUser,
  type activitiesInsertType,
} from "@repo/db"
import { type NextRequest, NextResponse } from "next/server"
import { auth } from "@/lib/auth"
import { checkPageAccount } from "@/lib/page-account"
import { z, ZodError } from "@repo/validation"
import { headers } from "next/headers"
import {
  normalizeMobileActivity,
  normalizeGpxActivity,
  normalizeManualActivity,
  NormalizationError,
  type NormalizedActivityData,
} from "@/lib/normalization"

const MAX_PAGE_SIZE = 100
const integerParam = z.string().regex(/^\d+$/).transform(Number)
const paginationSchema = z.object({
  page: integerParam.pipe(z.int().nonnegative()),
  limit: integerParam.pipe(z.int().min(1).max(MAX_PAGE_SIZE)),
}).refine(({ page, limit }) => Number.isSafeInteger(page * limit))

export async function GET(req: NextRequest) {
  try {
    const session = await auth.api.getSession({
      headers: await headers()
    })
    if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 })

    const { searchParams } = req.nextUrl
    const pagination = paginationSchema.safeParse({
      page: searchParams.get("page") ?? "0",
      limit: searchParams.get("limit") ?? "5",
    })
    if (!pagination.success) {
      return NextResponse.json(
        { error: `Expected a nonnegative page and an integer limit from 1 to ${MAX_PAGE_SIZE}` },
        { status: 400 }
      )
    }

    const { page, limit } = pagination.data
    const data = await getActivitiesByUser(session.user.id, limit, page * limit)
    // Preserve the existing response without joining the same user on every row.
    return NextResponse.json(data.map(row => ({ ...row, userName: session.user.name })))
  } catch (err) {
    console.error(err)
    return NextResponse.json({ error: err }, { status: 500 })
  }
}

/** Sources the client may post an activity from. */
const ACTIVITY_SOURCES = ["mobile", "gpx", "manual"] as const
type ActivitySource = (typeof ACTIVITY_SOURCES)[number]
const MAX_ACTIVITY_BODY_BYTES = 12_000_000
const recordingSchema = z.object({
  id: z.string().min(1).max(100),
  userId: z.string().min(1).max(255),
})

function recordedActivityId(userId: string, recordingId: string) {
  const hex = createHash("sha256").update(JSON.stringify([userId, recordingId])).digest("hex")
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-8${hex.slice(13, 16)}-8${hex.slice(17, 20)}-${hex.slice(20, 32)}`
}

/** Returns null if the body exceeds the limit, including streamed uploads. */
async function readActivityBody(req: NextRequest): Promise<string | null> {
  if (Number(req.headers.get("content-length")) > MAX_ACTIVITY_BODY_BYTES) return null
  if (!req.body) return ""

  const reader = req.body.getReader()
  const decoder = new TextDecoder()
  let bytesRead = 0
  let text = ""

  try {
    while (true) {
      const { done, value } = await reader.read()
      if (done) return text + decoder.decode()

      bytesRead += value.byteLength
      if (bytesRead > MAX_ACTIVITY_BODY_BYTES) {
        void reader.cancel().catch(() => {})
        return null
      }
      text += decoder.decode(value, { stream: true })
    }
  } finally {
    reader.releaseLock()
  }
}

function isActivitySource(value: unknown): value is ActivitySource {
  return (
    typeof value === "string" &&
    (ACTIVITY_SOURCES as readonly string[]).includes(value)
  )
}

/** Maps a normalized activity onto the drizzle insert payload. `null` becomes
 *  `undefined` so drizzle omits the column instead of writing NULL. */
function toInsertPayload(
  userId: string,
  normalized: NormalizedActivityData
): activitiesInsertType {
  return {
    userId,
    type: normalized.type,
    title: normalized.title,
    description: normalized.description ?? undefined,
    location: normalized.location ?? undefined,
    distance: normalized.distance,
    duration: normalized.duration,
    elevationGain: normalized.elevationGain,
    elevationLoss: normalized.elevationLoss,
    encodedPolyline: normalized.encodedPolyline ?? undefined,
    maxSpeedMps: normalized.maxSpeedMps ?? undefined,
    startTime: normalized.startTime ?? undefined,
    endTime: normalized.endTime ?? undefined,
  }
}

export async function POST(req: NextRequest) {
  try {
    const session = await auth.api.getSession({
      headers: await headers(),
    })

    if (!session) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
    }
    const mismatch = checkPageAccount(req, session.user.id)
    if (mismatch) return mismatch

    const rawBody = await readActivityBody(req)
    if (rawBody === null) {
      return NextResponse.json(
        { error: "Request body is too large (max 12 MB)" },
        { status: 413 }
      )
    }

    const userId = session.user.id

    let body: unknown
    try {
      body = JSON.parse(rawBody)
    } catch (err) {
      if (!(err instanceof SyntaxError)) throw err
      return NextResponse.json(
        { error: "Request body must be valid JSON" },
        { status: 400 }
      )
    }

    if (typeof body !== "object" || body === null) {
      return NextResponse.json(
        { error: "Request body must be a JSON object" },
        { status: 400 }
      )
    }

    const { source, data, recording } = body as {
      source?: unknown
      data?: unknown
      recording?: unknown
    }

    if (!isActivitySource(source)) {
      return NextResponse.json(
        {
          error: `Unsupported activity source. Expected one of: ${ACTIVITY_SOURCES.join(", ")}`,
        },
        { status: 400 }
      )
    }

    if (data === undefined || data === null) {
      return NextResponse.json(
        { error: "Missing required field: 'data'" },
        { status: 400 }
      )
    }

    // Both error types are bad client input (400). Anything else is a server
    // bug and falls through to the 500.
    let normalized: NormalizedActivityData
    let activityId: string | undefined
    try {
      switch (source) {
        case "mobile":
          if (recording !== undefined) {
            const origin = recordingSchema.parse(recording)
            if (origin.userId !== userId) {
              return NextResponse.json(
                { error: "Sign back in to the account that started this recording." },
                { status: 409 },
              )
            }
            activityId = recordedActivityId(userId, origin.id)
          }
          normalized = normalizeMobileActivity(data)
          break
        case "gpx":
          normalized = normalizeGpxActivity(data)
          break
        case "manual":
          normalized = normalizeManualActivity(data)
          break
      }
    } catch (err) {
      if (err instanceof ZodError) {
        return NextResponse.json(
          { error: "Validation failed", detailedError: err.issues },
          { status: 400 }
        )
      }

      if (err instanceof NormalizationError) {
        return NextResponse.json(
          { error: err.message },
          { status: 400 }
        )
      }

      throw err
    }

    // A failed streams or timed effort insert rolls back the entire activity.
    const created = await CreateActivity(
      { ...toInsertPayload(userId, normalized), activityId },
      normalized.streams ?? undefined,
      normalized.efforts,
    )

    return NextResponse.json({ success: true, data: created }, { status: 201 })
  } catch (err) {
    console.error("POST /api/activities failed:", err)
    return NextResponse.json({ error: "Internal server error" }, { status: 500 })
  }
}
