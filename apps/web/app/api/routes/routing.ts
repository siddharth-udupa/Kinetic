import { haversineDistance } from "@repo/gpx"
import { NearbyPointsSchema, PathResultSchema, type PathPreview } from "@repo/validation"
import { auth } from "@/lib/auth"
import { requestRoute } from "./engine"

export { readJson } from "@repo/validation/read-json"

export const failure = (error: string, status: number) => Response.json({ error }, { status })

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
  const response = await requestRoute("path", draft, request.signal)
  if (response instanceof Response) return response

  const { data } = response
  if (draft.suggestNearby && data && typeof data === "object" && "nearby" in data) {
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
  if (result.success && result.data.legs.length === draft.points.length - (draft.closed ? 0 : 1)
    && result.data.snapped.length === result.data.legs.length + 1) return result.data
  return failure("Routing unavailable. Try again.", 502)
}
