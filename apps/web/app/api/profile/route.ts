import { editProfile, getProfileHeader } from "@repo/db"
import { AthleteEdit, PHOTO_BODY_LIMIT, z } from "@repo/validation"
import { NextResponse } from "next/server"
import { athletePhoto } from "@/lib/athlete-photo"
import { profileRead, profileWrite } from "./request"

export const GET = profileRead(z.strictObject({}), owner => getProfileHeader(owner))

export const PUT = profileWrite(AthleteEdit, async (owner, input) => {
  const avatar = input.avatar ? await athletePhoto(input.avatar) : input.avatar
  if (input.avatar && !avatar) {
    return NextResponse.json({ error: "Choose a still JPEG, PNG or WebP up to 8 MB and 25 megapixels." }, { status: 422 })
  }
  try {
    const result = await editProfile(owner, { ...input, avatar })
    if (result === "stale") {
      return NextResponse.json({ error: "Your profile changed elsewhere. Reopen the editor to review it." }, { status: 409 })
    }
    return result
  } catch (error) {
    const cause = error instanceof Error ? error.cause : null
    if (cause instanceof Error && "code" in cause && cause.code === "23505" &&
      "constraint" in cause && cause.constraint === "user_username_unique") {
      return NextResponse.json({ error: "That username is already taken." }, { status: 409 })
    }
    throw error
  }
}, PHOTO_BODY_LIMIT)
