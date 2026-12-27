import { LoopRequestSchema, LoopResponseSchema } from "@repo/validation"
import { requestRoute } from "../engine"
import { owner, readJson } from "../routing"

export async function POST(request: Request) {
  const userId = await owner(request)
  if (userId instanceof Response) return userId

  const input = LoopRequestSchema.safeParse(await readJson(request))
  if (!input.success) {
    return Response.json(
      { error: "Invalid loop request", issues: input.error.issues },
      { status: 400 }
    )
  }

  const response = await requestRoute("loop", input.data, request.signal)
  if (response instanceof Response) return response
  const { data, headers } = response
  const result = LoopResponseSchema.safeParse(data)
  if (!result.success || result.data.profile !== input.data.profile ||
    result.data.requestedDistanceMeters !== input.data.distanceMeters ||
    (input.data.seed !== undefined && result.data.seed !== input.data.seed)) {
    const requestId = headers.get("x-request-id")
    console.error(`[routes] ${requestId} invalid /loop response`)
    return Response.json(
      { error: "The route engine returned an invalid response", requestId },
      { status: 502, headers }
    )
  }
  return Response.json(result.data, { headers })
}
