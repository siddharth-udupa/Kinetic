import type { LoopRequest, PathPreview } from "@repo/validation"
import { readJson } from "@repo/validation/read-json"
import { routingUrl } from "@repo/validation/routing-url"

// Leave time to receive the body after a 3 s path or 25 s loop search.
// A loop response contains up to six polylines.
const limits = {
  path: { timeout: 4_000, bytes: 1_000_000 },
  loop: { timeout: 30_000, bytes: 6_000_000 },
}

export async function requestRoute(
  endpoint: keyof typeof limits,
  input: PathPreview | LoopRequest,
  signal: AbortSignal
) {
  const engine = routingUrl("ROUTE_ENGINE_URL", process.env)
  const requestId = crypto.randomUUID()
  const deadline = AbortSignal.timeout(limits[endpoint].timeout)
  const body = JSON.stringify(input)
  const headers = new Headers({ "x-request-id": requestId, "cache-control": "no-store" })
  const failure = (error: string, status: number) => Response.json({ error, requestId }, { status, headers })
  if (!engine) {
    console.error(`[routes] ${requestId} Set ROUTE_ENGINE_URL to a reachable route engine HTTP(S) base URL.`)
    return failure("Routing unavailable. Try again.", 502)
  }

  let response: Response
  let data: unknown
  try {
    response = await fetch(`${engine}/${endpoint}`, {
      method: "POST",
      headers: { "content-type": "application/json", "x-request-id": requestId },
      body,
      signal: AbortSignal.any([deadline, signal]),
      cache: "no-store",
      redirect: "error",
    })
    data = await readJson(response, limits[endpoint].bytes)
  } catch {
    if (signal.aborted) return new Response(null, { status: 499 })
    const reason = deadline.aborted ? "timed out" : "unavailable"
    console.error(`[routes] ${requestId} /${endpoint} ${reason}`)
    return failure(`Routing ${reason}. Try again.`, deadline.aborted ? 504 : 502)
  }

  if (response.ok) return { data, headers }

  if (response.status === 429) {
    const retry = response.headers.get("retry-after")
    if (retry && /^\d+$/.test(retry)) headers.set("retry-after", retry)
    return failure("Busy. Retry in a moment.", 429)
  }
  if (response.status === 504) return failure("Routing timed out. Try again.", 504)
  if ((response.status === 400 || response.status === 422) && data && typeof data === "object"
    && "error" in data && typeof data.error === "string") return failure(data.error, response.status)

  console.error(`[routes] ${requestId} /${endpoint} engine HTTP ${response.status}`)
  return failure("Routing unavailable. Try again.", 502)
}
