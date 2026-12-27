import { type NextRequest, NextResponse } from "next/server"
import { auth } from "@/lib/auth"
import { checkPageAccount } from "@/lib/page-account"
import { headers } from "next/headers"
import { getUserById, getUserIdByUsername, updateUserUsername } from "@repo/db"

const USERNAME_PATTERN = /^[a-z0-9_]{3,20}$/

async function usernameAvailable(username: string, userId: string) {
  const existingId = await getUserIdByUsername(username)
  return existingId === null || existingId === userId
}

/** Return only availability for a handle lookup, otherwise the signed-in user's profile. */
export async function GET(req: NextRequest) {
  try {
    const session = await auth.api.getSession({ headers: await headers() })
    if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 })

    const candidate = req.nextUrl.searchParams.get("checkUsername")
    if (candidate !== null) {
      const username = candidate.trim().toLowerCase()
      if (!USERNAME_PATTERN.test(username)) {
        return NextResponse.json({ error: "Invalid username" }, { status: 422 })
      }
      const available = await usernameAvailable(username, session.user.id)
      return NextResponse.json({ available }, { headers: { "Cache-Control": "no-store" } })
    }

    const found = await getUserById(session.user.id)
    if (!found) return NextResponse.json({ error: "User not found" }, { status: 404 })

    return NextResponse.json({
      user: {
        id: found.id,
        name: found.name,
        username: found.username,
        email: found.email,
        image: found.image,
      },
    })
  } catch (err) {
    console.error("[GET /api/user]", err)
    return NextResponse.json({ error: "Internal server error" }, { status: 500 })
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const session = await auth.api.getSession({
      headers: await headers()
    })
    if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
    const mismatch = checkPageAccount(req, session.user.id)
    if (mismatch) return mismatch

    const body = await req.json()
    const { username } = body ?? {}

    if (!username || typeof username !== "string") {
      return NextResponse.json({ error: "Missing or invalid username" }, { status: 400 })
    }

    const trimmed = username.trim().toLowerCase()

    if (!USERNAME_PATTERN.test(trimmed)) {
      return NextResponse.json(
        { error: "Username must be 3-20 characters: letters, numbers, and underscores only." },
        { status: 422 }
      )
    }

    if (!(await usernameAvailable(trimmed, session.user.id))) {
      return NextResponse.json({ error: "Username is already taken." }, { status: 409 })
    }

    const updated = await updateUserUsername(session.user.id, trimmed)
    return NextResponse.json({ user: updated })
  } catch (err) {
    // Another user can claim the handle between the lookup and the update.
    const cause = err instanceof Error ? err.cause : null
    if (
      cause instanceof Error &&
      "code" in cause && cause.code === "23505" &&
      "constraint" in cause && cause.constraint === "user_username_unique"
    ) {
      return NextResponse.json({ error: "Username is already taken." }, { status: 409 })
    }
    console.error("[PATCH /api/user]", err)
    return NextResponse.json({ error: "Internal server error" }, { status: 500 })
  }
}
