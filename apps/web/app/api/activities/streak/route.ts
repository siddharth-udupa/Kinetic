import { getWeeklyStreak } from "@repo/db"
import { ProgressQuery } from "@repo/validation"
import { profileRead } from "../../profile/request"

export const GET = profileRead(ProgressQuery, async (owner, { timeZone }) => {
  const now = new Date()
  const streak = await getWeeklyStreak(owner, timeZone, now)
  return { ...streak, now: now.getTime() }
})
