import { encodePolyline } from "@repo/gpx"
import {
  applyNearby, MAX_NEARBY_METRES, PathPreviewSchema, PathResultSchema, routeEditError,
  type NearbyPoints, type Waypoint,
} from "@repo/validation"
import type { Request, Response } from "express"
import { distanceBetween as metres } from "../geo/point.js"
import { ValhallaError } from "../valhalla/errors.js"
import { route, type RouteResult } from "../valhalla/route.js"
import type { Costing, ValhallaLocation } from "../valhalla/types.js"
import { findNearby, SNAP_METRES } from "./nearby.js"
import { requestIdOf } from "./request-id.js"

let active = 0

function collapsesAtMapPrecision(line: Waypoint[]): boolean {
  const lat = Math.round(line[0].lat * 1e5)
  const lng = Math.round(line[0].lng * 1e5)
  return line.every(p => Math.round(p.lat * 1e5) === lat && Math.round(p.lng * 1e5) === lng)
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
      if (!suggestNearby || !(error instanceof ValhallaError) || error.rejection !== "no_access") throw error
      const proposed = await findNearby(input.data, policy, options)
      if ("error" in proposed) return reject(proposed.error)
      // Verify the complete proposed draft under the same rules as preview and save.
      const draft = applyNearby(input.data, proposed)
      const issue = routeEditError(draft)
      if (issue) return reject(issue)
      suggestion = proposed
      stops = withReturn(draft.points)
      trip = (await calculate()).trip
    }
    if (closed) {
      const first = trip.legs[0].points[0]
      const last = trip.legs[trip.legs.length - 1].points.at(-1)
      if (last && metres(first, last) > 0.2) trip = (await calculate(first)).trip
    }
    if (trip.summary.has_ferry) return reject("This route uses a ferry. Choose another crossing.")
    if (trip.summary.length > 100) return reject("Shorten the route to 100 km or less.")
    const snapped: Waypoint[] = []
    const legs = []
    for (const [i, leg] of trip.legs.entries()) {
      const line = leg.points
      const start = line[0]
      const end = line[line.length - 1]
      if (metres(start, stops[i]) > SNAP_METRES) return reject(`Move point ${i + 1} closer to a road.`)
      if (metres(end, stops[i + 1]) > SNAP_METRES) return reject(`Move point ${(i + 1) % points.length + 1} closer to a road.`)
      if (!i) snapped.push(start)
      if (metres(snapped[i], start) > 0.2) return reject("Move the point at the junction to connect both roads.")
      // Sub-metre differences accepted by the snap check can fall on opposite
      // sides of a precision-5 rounding boundary. Encode a single shared vertex.
      line[0] = snapped[i]
      if (closed && i === trip.legs.length - 1) {
        if (metres(snapped[0], end) > 0.2) return reject("The return misses the start. Move the start point.")
        line[line.length - 1] = snapped[0]
      }
      if (!leg.summary?.length || metres(line[0], line[line.length - 1]) < 1 || collapsesAtMapPrecision(line)) {
        return reject("Choose two different road positions.")
      }
      snapped.push(line[line.length - 1])
      legs.push({ shape: encodePolyline(line), distance: Math.round(leg.summary.length * 1000) })
    }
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
    if (abort.signal.aborted) return
    if (!(error instanceof ValhallaError)) throw error
    switch (error.rejection) {
      case "no_access": return reject(`No mapped ${profile === "bike" ? "cycling" : "pedestrian"} access near a pin. Try a side road.`)
      case "disconnected": return reject("These roads don't connect for this activity. Try another crossing.")
      case "too_long": return reject("Shorten the route to 100 km or less.")
    }
    return res.status(error.code === "timeout" ? 504 : 502).json({ error: "Routing unavailable. Try again." })
  } finally {
    active--
  }
}
