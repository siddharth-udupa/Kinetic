import { encodePolyline } from "@repo/gpx"
import {
  applyNearby, MAX_NEARBY_METRES, PathPreviewSchema, PathResultSchema, type NearbyPoints, type Waypoint,
} from "@repo/validation"
import type { Request, Response } from "express"
import { distanceBetween as metres } from "../geo/point.js"
import { decodePolyline6 } from "../geo/polyline.js"
import { ValhallaError } from "../valhalla/errors.js"
import { isRecord } from "../valhalla/guards.js"
import { route } from "../valhalla/route.js"
import type { Costing, RouteResult, ValhallaLocation } from "../valhalla/types.js"
import { findNearby, SNAP_METRES } from "./nearby.js"
import { requestIdOf } from "./request-id.js"

let active = 0

function routingCode(error: unknown) {
  if (error instanceof ValhallaError && error.code === "http" && error.statusCode === 400 && isRecord(error.body)) {
    return error.body.error_code
  }
}

function locations(stops: Waypoint[], anchor?: Waypoint): ValhallaLocation[] {
  return stops.map((point, i) => {
    if (anchor && (i === 0 || i === stops.length - 1)) {
      return { lat: anchor.lat, lon: anchor.lng, type: "break", radius: 1, search_cutoff: 2 }
    }
    // Valhalla normally merges snaps within 5 m of a junction. Two close
    // pins on the same street can otherwise become a zero-length leg.
    const close = (i > 0 && metres(point, stops[i - 1]) <= 10)
      || (i + 1 < stops.length && metres(point, stops[i + 1]) <= 10)
    return {
      lat: point.lat, lon: point.lng, type: "break", radius: SNAP_METRES, search_cutoff: SNAP_METRES,
      node_snap_tolerance: close ? 0 : undefined,
    }
  })
}

export async function path(req: Request, res: Response) {
  const input = PathPreviewSchema.safeParse(req.body)
  if (!input.success) return res.status(400).json({ error: "Invalid route points" })
  if (active >= 8) return res.status(429).set("Retry-After", "2").json({ error: "Busy. Retry in a moment." })
  const { points, closed, profile, suggestNearby } = input.data
  const withReturn = (pins: Waypoint[]) => closed ? [...pins, pins[0]] : pins
  let stops = withReturn(points)
  const reject = (error: string) => res.status(422).json({ error })
  const invalid = () => res.status(502).json({ error: "Incomplete routing data. Try again." })
  const abort = new AbortController()
  res.once("close", () => abort.abort())
  active++
  try {
    const options = {
      requestId: requestIdOf(res), timeoutMs: 3000,
      signal: AbortSignal.any([abort.signal, AbortSignal.timeout(3000)]),
    }
    const costing: Costing = profile === "bike" ? "bicycle" : "pedestrian"
    const policy = {
      costing,
      // The default bicycle profile can leave a highway for a slower parallel road.
      costing_options: profile === "bike" ? { bicycle: { use_roads: 1 } } : undefined,
    }
    const calculate = (anchor?: Waypoint) => route({
      ...policy, locations: locations(stops, anchor), directions_type: "none", units: "kilometers",
    }, options)
    let suggestion: NearbyPoints | undefined
    let trip: RouteResult["trip"]
    try {
      trip = (await calculate()).trip
    } catch (error) {
      if (!suggestNearby || routingCode(error) !== 171) throw error
      const proposed = await findNearby(input.data, policy, options)
      if ("error" in proposed) return reject(proposed.error)
      // Verify the complete proposed draft under the same rules as preview and save.
      suggestion = proposed
      stops = withReturn(applyNearby(input.data, proposed).points)
      trip = (await calculate()).trip
    }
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
    const far = snapped.findIndex((p, i) => metres(p, stops[i]) > SNAP_METRES)
    if (far >= 0) return reject(`Move point ${far + 1} closer to a road.`)
    if (closed && metres(snapped[0], snapped[snapped.length - 1]) > 0.2) return reject("The return misses the start. Move the start point.")
    const result = PathResultSchema.safeParse({
      snapped, legs, distance: Math.round(trip.summary.length * 1000), duration: Math.round(trip.summary.time),
    })
    if (!result.success) return invalid()
    if (suggestion) {
      for (const { index } of suggestion.nearby) {
        const offset = Math.ceil(metres(points[index], snapped[index]))
        if (offset > MAX_NEARBY_METRES) return reject(`Move point ${index + 1} closer to an accessible road.`)
        suggestion.maxMove = Math.max(suggestion.maxMove, offset)
      }
      return res.json(suggestion)
    }
    return res.json(result.data)
  } catch (error) {
    if (!(error instanceof ValhallaError)) throw error
    const code = routingCode(error)
    if (code === 171) return reject(`No mapped ${profile === "bike" ? "cycling" : "pedestrian"} access near a pin. Try a side road.`)
    if (code === 170 || code === 441 || code === 442) return reject("These roads don’t connect for this activity. Try another crossing.")
    if (code === 154) return reject("Shorten the route to 100 km or less.")
    return res.status(error.code === "timeout" ? 504 : 502).json({ error: "Routing unavailable. Try again." })
  } finally {
    active--
  }
}
