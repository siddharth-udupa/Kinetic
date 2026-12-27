import { z } from "@repo/validation"
import { decodePolyline6, InvalidPolylineError } from "../geo/polyline.js"
import { requestJson } from "./client.js"
import { ValhallaError } from "./errors.js"
import type { CallOptions, ValhallaRouteRequest } from "./types.js"

const summary = z.object({
  length: z.number().nonnegative(),
  has_ferry: z.boolean().optional(),
})
const responseSchema = z.object({
  trip: z.object({
    units: z.enum(["kilometers", "miles"]).optional(),
    summary: summary.extend({ time: z.number().nonnegative().max(Number.MAX_SAFE_INTEGER) }),
    legs: z.array(z.object({
      summary: summary.optional(),
      shape: z.string().min(2),
      elevation: z.array(z.number()).optional(),
    })),
  }),
})

/** Through locations shape a leg. Each intermediate break starts a new one. */
export async function route(request: ValhallaRouteRequest, options: CallOptions = {}) {
  const { data, requestId, durationMs } = await requestJson(
    "/route",
    { method: "POST", body: JSON.stringify(request) },
    options
  )

  const invalid = () => new ValhallaError("Incomplete routing data from Valhalla", {
    code: "invalid_response", requestId,
  })
  const result = responseSchema.safeParse(data)
  if (!result.success) throw invalid()
  const { trip } = result.data
  const expected = 1 + request.locations.slice(1, -1).filter(p => p.type !== "through").length
  if (trip.legs.length !== expected || (trip.units && trip.units !== (request.units ?? "kilometers"))) {
    throw invalid()
  }

  // Custom paths display every leg. Valhalla independently rounds its totals
  // and each leg to the nearest metre, so allow their combined rounding error.
  if (request.locations[0].type === "break") {
    let total = 0
    for (const leg of trip.legs) {
      if (!leg.summary) throw invalid()
      total += Math.round(leg.summary.length * 1000)
    }
    if (Math.abs(total - Math.round(trip.summary.length * 1000)) > (expected + 1) / 2) throw invalid()
  }

  try {
    const legs = trip.legs.map(leg => ({ ...leg, points: decodePolyline6(leg.shape) }))
    const has_ferry = trip.summary.has_ferry || legs.some(leg => leg.summary?.has_ferry)
    return { trip: { summary: { ...trip.summary, has_ferry }, legs }, requestId, durationMs }
  } catch (error) {
    if (error instanceof InvalidPolylineError) throw invalid()
    throw error
  }
}

export type RouteResult = Awaited<ReturnType<typeof route>>
