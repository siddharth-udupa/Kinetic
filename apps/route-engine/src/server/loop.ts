import type { Request, Response } from "express"
import { LoopRequestSchema, type LoopResponse } from "@repo/validation"
import {
  generateLoop,
  type LoopDiagnostics,
} from "../loop/index.js"
import { requestIdOf } from "./request-id.js"

// Each search can make eight Valhalla calls at once. Keep a separate allowance
// for interactive /path previews and reject excess searches without queuing.
const MAX_ACTIVE_SEARCHES = 2
let active = 0

export async function loop(
  request: Request,
  response: Response
): Promise<void> {
  const requestId = requestIdOf(response)
  const parsed = LoopRequestSchema.safeParse(request.body)

  if (!parsed.success) {
    response.status(400).json({
      error: "Invalid loop request",
      issues: parsed.error.issues,
    })
    return
  }

  if (active >= MAX_ACTIVE_SEARCHES) {
    response.status(429).set("Retry-After", "2").json({ error: "Busy. Retry in a moment." })
    return
  }

  const controller = new AbortController()
  response.once("close", () => controller.abort())
  let diagnostics: LoopDiagnostics | undefined
  let result: LoopResponse
  active++
  try {
    result = await generateLoop(parsed.data, {
      requestId,
      signal: controller.signal,
      onDiagnostics: (stats) => {
        diagnostics = stats
      },
    })
  } catch (error) {
    if (controller.signal.aborted) return
    throw error
  } finally {
    active--
  }
  if (controller.signal.aborted) return

  const best = result.routes[0]

  // One line per request: enough to tell whether a generation failed because
  // of distance, overlap or the shape, without dumping the payload.
  console.log(
    `[loop] ${requestId} ${result.profile} ${best.distanceMeters}m ` +
      `(target ${result.requestedDistanceMeters}m, accuracy ${(
        best.accuracy * 100
      ).toFixed(1)}%, ${result.routes.length} route(s), ` +
      `${diagnostics?.routedCount ?? 0} routed from ${
        diagnostics?.candidateCount ?? 0
      } seeds, ${diagnostics?.refinedCount ?? 0} refined, ` +
      `${diagnostics?.repairCount ?? 0} repair attempts, ` +
      `${diagnostics?.alternativeStartCount ?? 0} alternative start(s), ` +
      `overlap ${best.repeatedRoadPercent.toFixed(1)}%, ` +
      `crossings ${best.selfIntersections}, ` +
      `${result.warnings.length} warning(s))`
  )

  response.json(result)
}
