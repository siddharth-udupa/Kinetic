import { getWeeklyStreak } from "@repo/db"
import { type NextRequest, NextResponse } from "next/server"
import { auth } from "@/lib/auth"

export async function GET(request: NextRequest) {
  const session = await auth.api.getSession({ headers: request.headers })
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 })

  const zone = request.nextUrl.searchParams.get("timeZone") ?? "UTC"
  let timeZone: string
  try {
    timeZone = new Intl.DateTimeFormat("en", { timeZone: zone }).resolvedOptions().timeZone
  } catch (error) {
    if (!(error instanceof RangeError)) throw error
    return NextResponse.json({ error: "Invalid time zone" }, { status: 400 })
  }

  const now = new Date()
  const streak = await getWeeklyStreak(session.user.id, timeZone, now)
  return NextResponse.json({ ...streak, now: now.getTime() })
}
