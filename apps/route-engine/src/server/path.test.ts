import assert from "node:assert/strict"
import { test } from "node:test"
import { decodePolyline, encodePolyline } from "@repo/gpx"
import { applyNearby, NearbyPointsSchema, PathResultSchema, type Waypoint } from "@repo/validation"
import type { Request, Response as ExpressResponse } from "express"
import { distanceToShape } from "../geo/shape.js"
import { path } from "./path.js"

const a = { lat: 12, lng: 77 }
const b = { lat: 12.001, lng: 77.001 }
const c = { lat: 12.002, lng: 77.002 }
const request = { points: [a,b], closed: false, profile: "foot" }
const crossing = {
  points: [{ lat: 12.903398, lng: 77.470032 }, { lat: 12.903301, lng: 77.469875 }],
  closed: false, profile: "bike" as const,
}

function failure(error_code: number, status = 400) {
  return Response.json({ error_code, error: "Valhalla error" }, { status })
}

function located(...positions: Waypoint[][]) {
  return Response.json(positions.map(edges => ({
    edges: edges.map(p => ({ correlated_lat: p.lat, correlated_lon: p.lng })),
  })))
}

function trip(...lines: Waypoint[][]) {
  return Response.json({ trip: {
    summary: { length: lines.length === 1 ? 0.157 : 0.315, time: 120.4 },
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

test("a nearby road is offered only after verifying distinct stops with the same bicycle profile", async t => {
  const start = { lat: 12.903019, lng: 77.469709 }
  const finish = { lat: 12.903156, lng: 77.469464 }
  const responses = [
    failure(171),
    located([], [], [finish, start], [start, { ...start, lng: 77.469708 }, finish]),
    trip([start, finish]),
  ]
  const calls: { url: string, body: Record<string, unknown> }[] = []
  t.mock.method(globalThis, "fetch", async (url: string, options: RequestInit) => {
    calls.push({ url: new URL(url).pathname, body: JSON.parse(String(options.body)) })
    return responses.shift()
  })
  const { status, data } = await submit({ ...crossing, suggestNearby: true })
  assert.equal(status, 200)
  assert.deepEqual(calls.map(call => call.url), ["/route", "/locate", "/route"])
  for (const { body } of calls) {
    assert.equal(body.costing, "bicycle")
    assert.deepEqual(body.costing_options, { bicycle: { use_roads: 1 } })
  }
  assert.equal(PathResultSchema.safeParse(data).success, false)
  const suggestion = NearbyPointsSchema.parse(data)
  assert.equal(suggestion.maxMove, 55)
  assert.deepEqual(applyNearby(crossing, suggestion).points, [start, finish])
})

test("leave accessible pins in place and verify the proposed closing leg", async t => {
  const moved = { ...a, lat: 12.0004 }
  const responses = [failure(171), located([], [b], [moved], [c]), trip([moved,b],[b,moved])]
  t.mock.method(globalThis, "fetch", async () => responses.shift())
  const { status, data } = await submit({ ...request, closed: true, suggestNearby: true })
  assert.equal(status, 200)
  assert.deepEqual(NearbyPointsSchema.parse(data).nearby, [{ ...moved, index: 0 }])
})

test("never offer an unreachable, distant, or collapsed alternative", async t => {
  const moved = { ...a, lat: 12.0004 }
  const responses = [
    failure(171), located([], [b], [c], [b]),
    failure(171), located([], [b], [moved], [b]), failure(442),
    failure(171), located([], [b], [moved], [b]), trip([{ ...a, lat: 12.00069 },b]),
    failure(171), located([], [], [moved], [moved]),
    failure(171), located([]),
  ]
  t.mock.method(globalThis, "fetch", async () => responses.shift())
  const preview = { ...request, suggestNearby: true }
  assert.equal((await submit(preview)).status, 422)
  assert.equal((await submit(preview)).status, 422)
  assert.equal((await submit(preview)).status, 422)
  assert.equal((await submit({ ...preview, points: [a, { ...a, lat: 11.99998 }] })).status, 422)
  assert.equal((await submit(preview)).status, 502)
  assert.equal(responses.length, 0)
})

test("no suggestions for saves, disconnected roads or upstream failures", async t => {
  const responses = [failure(171), failure(442), failure(171, 500), failure(130)]
  const calls = t.mock.method(globalThis, "fetch", async () => responses.shift())
  const preview = { ...request, suggestNearby: true }
  assert.equal((await submit(request)).status, 422)
  assert.equal((await submit(preview)).status, 422)
  assert.equal((await submit(preview)).status, 502)
  assert.equal((await submit(preview)).status, 502)
  assert.equal(calls.mock.callCount(), 4)
})

test("NICE Road crossing offers two usable service-road positions for Ride and Run", {
  skip: process.env.TEST_VALHALLA !== "1",
}, async () => {
  for (const profile of ["bike", "foot"] as const) {
    const draft = { ...crossing, profile }
    const preview = await submit({ ...draft, suggestNearby: true })
    assert.equal(preview.status, 200)
    const suggestion = NearbyPointsSchema.parse(preview.data)
    assert.equal(suggestion.nearby.length, 2)
    const accepted = applyNearby(draft, suggestion)
    const result = await submit(accepted)
    assert.equal(result.status, 200)
    const { distance } = PathResultSchema.parse(result.data)
    assert.ok(distance >= 20 && distance <= 50)
  }
})

test("distinct pins near a service-road junction survive the default 5 m node snap", {
  skip: process.env.TEST_VALHALLA !== "1",
}, async () => {
  const points = [{ lat: 12.903019, lng: 77.469709 }, { lat: 12.90303, lng: 77.469683 }]
  const { status, data } = await submit({ points, profile: "bike", closed: false })
  assert.equal(status, 200)
  assert.ok(PathResultSchema.parse(data).distance >= 2)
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

test("a sub-metre join and return stay connected after precision-5 rounding", async t => {
  const start = { ...a, lat: a.lat + 0.000004 }
  const junction = { ...b, lat: b.lat + 0.000004 }
  const next = { ...b, lat: b.lat + 0.000005 }
  const end = { ...a, lat: a.lat + 0.000005 }
  t.mock.method(globalThis, "fetch", async () => trip([start, junction], [next, end]))
  const { status, data } = await submit({ ...request, closed: true })
  assert.equal(status, 200)
  const result = PathResultSchema.parse(data)
  const [out, back] = result.legs.map(leg => decodePolyline(leg.shape))
  assert.deepEqual(out.at(-1), back[0])
  assert.deepEqual(back.at(-1), out[0])
  assert.deepEqual(result.snapped, [start, junction, start])
})

test("a leg that vanishes at map precision is rejected", async t => {
  const points = [
    { lat: 12.000004, lng: 77.000004 },
    { lat: 11.999996, lng: 76.999996 },
  ]
  t.mock.method(globalThis, "fetch", async () => trip(points))
  assert.equal((await submit({ ...request, points })).status, 422)
})

test("malformed numbers, missing summaries and inconsistent leg totals cannot be saved", async t => {
  const { trip: valid } = await trip([a, b]).json()
  const legs = valid.legs
  const replies = [
    { ...valid, units: "miles" },
    { ...valid, legs: [{ shape: legs[0].shape }] },
    { ...valid, summary: { ...valid.summary, time: "120" } },
    { ...valid, summary: { ...valid.summary, length: 5 } },
    { ...valid, legs: [null] },
  ]
  t.mock.method(globalThis, "fetch", async () => Response.json({ trip: replies.shift() }))
  while (replies.length) assert.equal((await submit(request)).status, 502)
})

test("an unchanged road projection cannot be offered as a nearby edit", async t => {
  const responses = [failure(171), located([], [b], [a], [b])]
  const calls = t.mock.method(globalThis, "fetch", async () => responses.shift())
  assert.equal((await submit({ ...request, suggestNearby: true })).status, 422)
  assert.equal(calls.mock.callCount(), 2)
})
