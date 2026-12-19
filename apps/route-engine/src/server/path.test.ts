import assert from "node:assert/strict"
import { test } from "node:test"
import { decodePolyline, encodePolyline } from "@repo/gpx"
import { PathResultSchema, type Waypoint } from "@repo/validation"
import type { Request, Response as ExpressResponse } from "express"
import { distanceToShape } from "../geo/shape.js"
import { path } from "./path.js"

const a = { lat: 12, lng: 77 }
const b = { lat: 12.001, lng: 77.001 }
const c = { lat: 12.002, lng: 77.002 }
const request = { points: [a,b], closed: false, profile: "foot" }

function trip(...lines: Waypoint[][]) {
  return Response.json({ trip: {
    summary: { length: 0.315, time: 120.4 },
    legs: lines.map(line => ({
      shape: encodePolyline(line.map(p => ({ lat: p.lat * 10, lng: p.lng * 10 }))),
      summary: { length: 0.157 },
    })),
  } })
}

async function submit(body: unknown) {
  let status = 200
  let data: unknown
  const response = {
    locals: { requestId: "path-test" },
    once() {},
    status(code: number) { status = code; return this },
    json(value: unknown) { data = value },
  }
  await path({ body } as Request, response as unknown as ExpressResponse)
  return { status, data }
}

test("preserves ordered road legs and converts precision and units", async t => {
  t.mock.method(globalThis, "fetch", async (_url: string, options: RequestInit) => {
    const body = JSON.parse(String(options.body))
    assert.equal(body.costing, "pedestrian")
    assert.equal(body.costing_options, undefined)
    assert.equal(body.locations.length, 3)
    return trip([a,b],[b,c])
  })
  const { status, data } = await submit({ ...request, points: [a,b,c] })
  assert.equal(status, 200)
  const result = PathResultSchema.parse(data)
  assert.equal(result.distance, 315)
  assert.equal(result.duration, 120)
  assert.deepEqual(result.snapped, [a,b,c])
  assert.deepEqual(decodePolyline(result.legs[1].shape), [b,c])
})

test("custom rides reduce the penalty for busy roads while retaining bicycle routing", async t => {
  t.mock.method(globalThis, "fetch", async (_url: string, options: RequestInit) => {
    const body = JSON.parse(String(options.body))
    assert.equal(body.costing, "bicycle")
    assert.deepEqual(body.costing_options, { bicycle: { use_roads: 1 } })
    return trip([a,b])
  })
  assert.equal((await submit({ ...request, profile: "bike" })).status, 200)
})

test("northbound ride stays on NH66 from Maravante to Navunda", {
  skip: process.env.TEST_VALHALLA !== "1",
}, async () => {
  const points = [
    { lat: 13.71727, lng: 74.64174 },
    { lat: 13.72252, lng: 74.64295 },
    { lat: 13.74549, lng: 74.63849 },
  ]
  const { status, data } = await submit({ points, profile: "bike", closed: false })
  assert.equal(status, 200)
  const { legs } = PathResultSchema.parse(data)
  // Check the carriageway between the two junctions, without adding a shaping point.
  const highway = { lat: 13.730016, lng: 74.64151 }
  assert.ok(distanceToShape(highway, decodePolyline(legs[1].shape)) < 20)
})

test("never draws a missing leg, a gap, or a distant snap", async t => {
  const responses = [trip([a,b]), trip([a,b],[c,b]), trip([a,c])]
  t.mock.method(globalThis, "fetch", async () => responses.shift())
  assert.equal((await submit({ ...request, points: [a,b,c] })).status, 502)
  assert.equal((await submit({ ...request, points: [a,b,c] })).status, 422)
  assert.equal((await submit(request)).status, 422)
  assert.equal((await submit({ ...request, points: [a] })).status, 400)
  assert.equal((await submit({ ...request, points: Array(20).fill(a), closed: true })).status, 400)
})

test("retries a split start once and rejects a return that still misses", async t => {
  let count = 0
  t.mock.method(globalThis, "fetch", async () => {
    count++
    return trip([a,b],[b,{ ...a, lat: 12.0001 }])
  })
  assert.equal((await submit({ ...request, closed: true })).status, 422)
  assert.equal(count, 2)
})
