import { saveGoal } from "@repo/db"
import { GoalInput } from "@repo/validation"
import { NextResponse } from "next/server"
import { profileWrite } from "../request"

export const PUT = profileWrite(GoalInput, async (owner, input) => {
  const saved = await saveGoal(owner, input)
  return saved ?? NextResponse.json({ error: "The week changed. Refresh your progress and try again." }, { status: 409 })
})
