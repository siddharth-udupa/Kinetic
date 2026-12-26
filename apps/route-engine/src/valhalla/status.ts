import { z } from "@repo/validation"
import { requestJson } from "./client.js"
import { ValhallaError } from "./errors.js"
import type { CallOptions } from "./types.js"

const statusSchema = z.object({
  version: z.string().trim().min(1),
  tileset_last_modified: z.number().int().nonnegative().optional(),
})

/** Proxies Valhalla's `/status`, used by the engine's health check. */
export async function getStatus(
  options: CallOptions = {}
) {
  const { data, requestId, durationMs } = await requestJson(
    "/status",
    { method: "GET" },
    { ...options, timeoutMs: options.timeoutMs ?? 1_500 }
  )

  const status = statusSchema.safeParse(data)
  if (!status.success) {
    throw new ValhallaError("Invalid Valhalla status", {
      code: "invalid_response",
      requestId,
    })
  }

  return { status: status.data, requestId, durationMs }
}
