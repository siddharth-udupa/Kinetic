import { type NextRequest, NextResponse } from "next/server"
import { auth } from "@/lib/auth"
import { checkPageAccount } from "@/lib/page-account"
import { headers } from "next/headers"
import {
  createUserPreferences,
  distanceUnit,
  elevationUnit,
  paceUnit,
  speedUnit,
  theme,
  timeFormat,
  updateUserPreference,
  weightUnit,
} from "@repo/db"
import { z } from "@repo/validation"

const preferencesPatchSchema = z.strictObject({
  theme: z.enum(theme.enumValues),
  distanceUnit: z.enum(distanceUnit.enumValues),
  elevationUnit: z.enum(elevationUnit.enumValues),
  paceUnit: z.enum(paceUnit.enumValues),
  speedUnit: z.enum(speedUnit.enumValues),
  weightUnit: z.enum(weightUnit.enumValues),
  timeFormat: z.enum(timeFormat.enumValues),
  onBoarded: z.boolean(),
}).partial()

export async function GET() {
  try {
    const session = await auth.api.getSession({ headers: await headers() })
    if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 })

    // Idempotent: creates the row when it is missing.
    const prefs = await createUserPreferences(session.user.id)
    return NextResponse.json(prefs)
  } catch (err) {
    console.error("[GET /api/preferences]", err)
    return NextResponse.json({ error: "Internal server error" }, { status: 500 })
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const session = await auth.api.getSession({ headers: await headers() })
    if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
    const mismatch = checkPageAccount(req, session.user.id)
    if (mismatch) return mismatch

    let body: unknown
    try {
      body = await req.json()
    } catch (err) {
      if (!(err instanceof SyntaxError)) throw err
      return NextResponse.json({ error: "Request body must be valid JSON" }, { status: 400 })
    }

    const patch = preferencesPatchSchema.safeParse(body)
    if (!patch.success) {
      return NextResponse.json(
        { error: "Invalid preferences", detailedError: patch.error.issues },
        { status: 400 }
      )
    }

    const updated = await updateUserPreference(session.user.id, patch.data)
    if (!updated) {
      return NextResponse.json({ error: "Preferences not found" }, { status: 404 })
    }

    return NextResponse.json(updated)
  } catch (err) {
    console.error("[PATCH /api/preferences]", err)
    return NextResponse.json({ error: "Internal server error" }, { status: 500 })
  }
}
