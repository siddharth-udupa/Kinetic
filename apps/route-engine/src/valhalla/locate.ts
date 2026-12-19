import { WaypointSchema, z } from "@repo/validation"
import { requestJson } from "./client.js"
import { ValhallaError } from "./errors.js"
import type { CallOptions, ValhallaRouteRequest } from "./types.js"

const location = z.object({
  edges: z.array(z.object({
    correlated_lat: WaypointSchema.shape.lat,
    correlated_lon: WaypointSchema.shape.lng,
  })),
})

/** One list of mode-accessible road positions per input point, in request order. */
export async function locate(request: ValhallaRouteRequest, options: CallOptions) {
  const { data, requestId } = await requestJson<unknown>(
    "/locate", { method: "POST", body: JSON.stringify(request) }, options
  )
  const result = z.array(location).length(request.locations.length).safeParse(data)
  if (!result.success) {
    throw new ValhallaError("Invalid road positions from Valhalla", { code: "invalid_response", requestId })
  }
  return result.data.map(({ edges }) => edges.map(edge => ({
    lat: edge.correlated_lat, lng: edge.correlated_lon,
  })))
}
