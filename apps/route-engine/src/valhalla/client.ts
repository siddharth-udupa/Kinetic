import { randomUUID } from "node:crypto"
import { readJson } from "@repo/validation/read-json"
import { valhallaUrl } from "../env.js"
import { ValhallaError } from "./errors.js"
import type { CallOptions } from "./types.js"

const DEFAULT_TIMEOUT_MS = 10_000
const MAX_RESPONSE_BYTES = 2_000_000

function transportError(
  error: unknown,
  requestId: string,
  timeoutMs: number
): ValhallaError {
  const timedOut =
    error instanceof Error &&
    (error.name === "TimeoutError" || error.name === "AbortError")

  return new ValhallaError(
    timedOut
      ? `Valhalla did not answer within ${timeoutMs} ms`
      : "Valhalla is unreachable",
    {
      code: timedOut ? "timeout" : "unreachable",
      requestId,
      cause: error,
    }
  )
}

export async function requestJson(
  path: string,
  init: RequestInit,
  options: CallOptions
): Promise<{ data: unknown; requestId: string; durationMs: number }> {
  const requestId = options.requestId ?? randomUUID()
  if (!valhallaUrl) {
    throw new ValhallaError("Valhalla is not configured", { code: "unreachable", requestId })
  }
  const requestedTimeoutMs = options.timeoutMs ?? DEFAULT_TIMEOUT_MS
  // Node's AbortSignal.timeout rejects fractional delays. The loop budget is
  // measured in floating-point milliseconds, so round down here, once.
  const timeoutMs = Number.isFinite(requestedTimeoutMs)
    ? Math.max(1, Math.floor(requestedTimeoutMs))
    : DEFAULT_TIMEOUT_MS
  const startedAt = performance.now()

  let response: Response
  let body: unknown
  try {
    response = await fetch(`${valhallaUrl}${path}`, {
      ...init,
      redirect: "error",
      headers: {
        ...(init.body ? { "content-type": "application/json" } : {}),
        "x-request-id": requestId,
        ...init.headers,
      },
      signal: options.signal ? AbortSignal.any([options.signal, AbortSignal.timeout(timeoutMs)]) : AbortSignal.timeout(timeoutMs),
    })
    body = await readJson(response, MAX_RESPONSE_BYTES)
  } catch (error) {
    const failure = transportError(error, requestId, timeoutMs)
    if (!options.signal?.aborted) console.error(`[valhalla] ${requestId} ${path} ${failure.code}`)
    throw failure
  }

  const durationMs = performance.now() - startedAt
  const method = init.method ?? "GET"
  console.log(
    `[valhalla] ${requestId} ${method} ${path} ${response.status} ${durationMs.toFixed(0)}ms`
  )

  if (!response.ok) {
    throw new ValhallaError(
      `Valhalla returned HTTP ${response.status}`,
      {
        code: "http",
        requestId,
        statusCode: response.status,
        body,
      }
    )
  }

  return { data: body, requestId, durationMs }
}
