import { APP_NAME } from "@repo/shared"
import { AthleteUsername, ShareId } from "@repo/validation"

const prefix = "mobile://athlete?id="

export function shareMessage(id: string, username: string | null) {
  const handle = username ? ` @${username}` : ""
  return `Find me on ${APP_NAME}${handle}\n${prefix}${id}`
}

export function findAthlete(input: string) {
  const value = input.trim()
  if (value.startsWith(prefix)) {
    const id = ShareId.safeParse(value.slice(prefix.length))
    return id.success ? { id: id.data } : undefined
  }
  const username = AthleteUsername.safeParse(value.replace(/^@/, ""))
  return username.success ? { username: username.data } : undefined
}

// Carry only a validated ID through the sign-in or onboarding redirect.
// There is no arbitrary return URL and no persistence between app launches.
let pending: { id: string, expires: number } | undefined

export function rememberAthlete(value: unknown) {
  const id = ShareId.safeParse(value)
  pending = id.success ? { id: id.data, expires: Date.now() + 15 * 60 * 1000 } : undefined
}

export function takeAthlete() {
  const saved = pending
  pending = undefined
  return saved && saved.expires > Date.now() ? saved.id : undefined
}
