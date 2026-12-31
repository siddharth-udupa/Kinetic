import { setProfileSharing } from "@repo/db"
import { ProfileSharing } from "@repo/validation"
import { NextResponse } from "next/server"
import { profileWrite } from "../request"

export const PUT = profileWrite(ProfileSharing, async (owner, input) => {
  const result = await setProfileSharing(owner, input)
  if (result === "stale") {
    return NextResponse.json({ error: "Your profile changed. Refresh the preview and try again." }, { status: 409 })
  }
  return result
})
