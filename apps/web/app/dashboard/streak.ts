"use server"

import { getWeeklyStreak } from "@repo/db"
import { headers } from "next/headers"
import { auth } from "@/lib/auth"

export async function loadWeeklyStreak(zone: string) {
  const session = await auth.api.getSession({ headers: await headers() })
  if (!session) throw new Error("Unauthorized")
  const timeZone = new Intl.DateTimeFormat("en", { timeZone: zone }).resolvedOptions().timeZone
  const now = new Date()
  return { ...await getWeeklyStreak(session.user.id, timeZone, now), now }
}
