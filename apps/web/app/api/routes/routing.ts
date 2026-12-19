import { haversineDistance } from "@repo/gpx"
import { NearbyPointsSchema, PathResultSchema, type PathPreview } from "@repo/validation"
import { auth } from "@/lib/auth"

export const failure = (error: string, status: number) => Response.json({ error }, { status })

// Bound streamed bodies too, even when Content-Length is absent.
export async function readJson(input: Request | Response, limit = 16384): Promise<unknown> {
  if (!input.body) return null
  const reader = input.body.getReader()
  const decoder = new TextDecoder()
  let text = ""
  let remaining = limit
  while (true) {
    const { done, value } = await reader.read()
    if (done) break
    remaining -= value.byteLength
    if (remaining < 0) {
      await reader.cancel()
      return null
    }
    text += decoder.decode(value, { stream: true })
  }
  try {
    return JSON.parse(text + decoder.decode())
  } catch {
    return null
  }
}

export async function owner(request: Request) {
  const session = await auth.api.getSession({ headers: request.headers })
  if (!session) return failure("Sign in again.", 401)
  // A tab can outlive its sign-in. The header can veto a request, never grant access.
  const expected = request.headers.get("x-route-account")
  if (expected !== null && expected !== session.user.id) {
    return failure("Account changed. Sign back in to the original account to continue.", 403)
  }
  return session.user.id
}

export async function routeDraft(draft: PathPreview, request: Request) {
  const engine = (process.env.ROUTE_ENGINE_URL ?? "http://localhost:8003").replace(/\/+$/, "")
  const deadline = AbortSignal.timeout(4000)
  try {
    const response = await fetch(`${engine}/path`, {
      method: "POST",
      headers: { "content-type": "application/json", "x-request-id": crypto.randomUUID() },
      body: JSON.stringify(draft),
      signal: AbortSignal.any([deadline, request.signal]),
      cache: "no-store",
    })
    const data = await readJson(response, 1_000_000)
    if ([422, 429, 504].includes(response.status) && data && typeof data === "object"
      && "error" in data && typeof data.error === "string") return failure(data.error, response.status)
    if (response.ok && draft.suggestNearby && data && typeof data === "object" && "nearby" in data) {
      const suggestion = NearbyPointsSchema.safeParse(data)
      if (suggestion.success) {
        const { nearby, maxMove } = suggestion.data
        const valid = nearby.every(({ index, lat, lng }, i) => {
          const original = draft.points[index]
          return original && (!i || index > nearby[i - 1].index)
            && haversineDistance(original.lat, original.lng, lat, lng) <= maxMove
        })
        if (valid) return Response.json(suggestion.data)
      }
      return failure("Invalid road suggestions. Try again.", 502)
    }
    const result = PathResultSchema.safeParse(data)
    if (response.ok && result.success && result.data.legs.length === draft.points.length - (draft.closed ? 0 : 1)
      && result.data.snapped.length === result.data.legs.length + 1) return result.data
  } catch {
    if (deadline.aborted) return failure("Routing timed out. Try again.", 504)
  }
  return failure("Routing unavailable. Try again.", 502)
}
