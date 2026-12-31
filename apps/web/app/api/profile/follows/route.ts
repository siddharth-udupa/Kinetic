import { changeFollow, getFollows } from "@repo/db"
import { FollowInput, FollowsQuery } from "@repo/validation"
import { NextResponse } from "next/server"
import { profileRead, profileWrite } from "../request"

export const GET = profileRead(FollowsQuery, getFollows)

export const PUT = profileWrite(FollowInput, async (owner, input) => {
  const result = await changeFollow(owner, input)
  if (result === "self") {
    return NextResponse.json({ error: "You can’t follow yourself." }, { status: 422 })
  }
  if (result === "private") {
    return NextResponse.json({ error: "Turn on profile sharing to follow an athlete." }, { status: 409 })
  }
  return result
})
