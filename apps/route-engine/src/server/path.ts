import { encodePolyline, haversineDistance } from "@repo/gpx"
import { PathResultSchema, PathSchema, type Waypoint } from "@repo/validation"
import type { Request, Response } from "express"
import { decodePolyline6 } from "../geo/polyline.js"
import { ValhallaError } from "../valhalla/errors.js"
import { route } from "../valhalla/route.js"
import { requestIdOf } from "./request-id.js"

const metres = (a: Waypoint, b: Waypoint) => haversineDistance(a.lat, a.lng, b.lat, b.lng)
let active = 0

export async function path(req: Request, res: Response) {
  const input = PathSchema.safeParse(req.body)
  if (!input.success) return res.status(400).json({ error: "Invalid route points" })
  if (active >= 8) return res.status(429).set("Retry-After", "2").json({ error: "Busy. Retry in a moment." })
  const { points, closed, profile } = input.data
  const stops = closed ? [...points, points[0]] : points
  const reject = (error: string) => res.status(422).json({ error })
  const invalid = () => res.status(502).json({ error: "Incomplete routing data. Try again." })
  const abort = new AbortController()
  res.once("close", () => abort.abort())
  active++
  try {
    const deadline = AbortSignal.any([abort.signal, AbortSignal.timeout(3000)])
    const calculate = (anchor?: Waypoint) => route({
      locations: stops.map(({ lat, lng }, i) =>
        anchor && (i === 0 || i === stops.length - 1)
          ? { lat: anchor.lat, lon: anchor.lng, type: "break", radius: 1, search_cutoff: 2 }
          : { lat, lon: lng, type: "break", radius: 30, search_cutoff: 30 }),
      costing: profile === "bike" ? "bicycle" : "pedestrian",
      // The default bicycle profile can leave a highway for a slower parallel road.
      costing_options: profile === "bike" ? { bicycle: { use_roads: 1 } } : undefined,
      directions_type: "none",
      units: "kilometers",
    }, { requestId: requestIdOf(res), timeoutMs: 3000, signal: deadline })
    let { trip } = await calculate()
    if (closed && trip.legs.length === stops.length - 1) {
      let first: Waypoint
      let last: Waypoint | undefined
      try {
        first = decodePolyline6(trip.legs[0].shape)[0]
        last = decodePolyline6(trip.legs[trip.legs.length - 1].shape).at(-1)
      } catch {
        return invalid()
      }
      if (first && last && metres(first, last) > 0.2) trip = (await calculate(first)).trip
    }
    if (!trip.summary || trip.legs.length !== stops.length - 1) return invalid()
    if (trip.summary.has_ferry) return reject("This route uses a ferry. Choose another crossing.")
    if (trip.summary.length > 100) return reject("Shorten the route to 100 km or less.")
    const snapped: Waypoint[] = []
    const legs = []
    for (const [i, leg] of trip.legs.entries()) {
      let line: Waypoint[]
      try {
        line = decodePolyline6(leg.shape)
      } catch {
        return invalid()
      }
      if (!line.length || line.some(p => Math.abs(p.lat) > 90 || Math.abs(p.lng) > 180)) return invalid()
      const start = line[0]
      const end = line[line.length - 1]
      if (!i) snapped.push(start)
      if (metres(snapped[i], start) > 0.2) return reject("Move the point at the junction to connect both roads.")
      if (line.length < 2 || !leg.summary?.length || metres(start, end) < 1) return reject("Choose two different road positions.")
      snapped.push(end)
      legs.push({ shape: encodePolyline(line), distance: Math.round(leg.summary.length * 1000) })
    }
    const far = snapped.findIndex((p, i) => metres(p, stops[i]) > 30)
    if (far >= 0) return reject(`Move point ${far + 1} closer to a road.`)
    if (closed && metres(snapped[0], snapped[snapped.length - 1]) > 0.2) return reject("The return misses the start. Move the start point.")
    const result = PathResultSchema.safeParse({
      snapped, legs, distance: Math.round(trip.summary.length * 1000), duration: Math.round(trip.summary.time),
    })
    return result.success ? res.json(result.data) : invalid()
  } catch (error) {
    if (!(error instanceof ValhallaError)) throw error
    if (error.statusCode && error.statusCode < 500) return reject("No connection found. Move points closer to accessible roads or change activity.")
    return res.status(error.code === "timeout" ? 504 : 502).json({ error: "Routing unavailable. Try again." })
  } finally {
    active--
  }
}
