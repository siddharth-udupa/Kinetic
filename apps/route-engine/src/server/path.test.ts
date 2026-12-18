import assert from "node:assert/strict"
import { test } from "node:test"
import { decodePolyline, encodePolyline } from "@repo/gpx"
import { PathResultSchema, type Waypoint } from "@repo/validation"
import type { Request, Response as ExpressResponse } from "express"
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
