import assert from "node:assert/strict"
import { test, type TestContext } from "node:test"
import { decodePolyline, encodePolyline } from "@repo/gpx"
import { LoopResponseSchema, type LoopRequest } from "@repo/validation"
import type { Request, Response as ExpressResponse } from "express"
import { countSelfIntersections, distanceBetween, type GeoPoint } from "../geo/index.js"
import { errorHandler } from "../server/error-handler.js"
import { loop } from "../server/loop.js"
import type { ValhallaRouteRequest } from "../valhalla/index.js"
import { createBudget } from "./budget.js"
import { routeCandidate } from "./candidate.js"
import { analyseRoute, createRouteMatcher } from "./quality.js"
import { mulberry32 } from "./random.js"
import { searchLoops } from "./search.js"
import { generateLineSeeds } from "./shapes.js"
import type { Candidate } from "./types.js"

const origin = { lat: 0, lng: 0 }
const context = {
  origin,
  profile: "bike" as const,
  targetDistanceMeters: 2_000,
  requestId: "regression",
}

function encode6(points: GeoPoint[]): string {
  return encodePolyline(points.map(({ lat, lng }) => ({ lat: lat * 10, lng: lng * 10 })))
}

function stubValhalla(t: TestContext, reply: (body: ValhallaRouteRequest) => Response) {
  t.mock.method(console, "log", () => {})
  t.mock.method(console, "error", () => {})
  t.mock.method(globalThis, "fetch", async (_url: string, init: RequestInit) =>
    reply(JSON.parse(String(init.body)))
  )
}

async function requestLoop(body: LoopRequest) {
  let status = 200
  let payload: unknown
  const request = { body } as Request
  const response = {
    locals: { requestId: "regression" },
    status(code: number) {
      status = code
      return this
    },
    json(value: unknown) {
      payload = value
    },
  } as unknown as ExpressResponse
  try {
    await loop(request, response)
  } catch (error) {
    errorHandler(error, request, response, () => {})
  }
  return { status, payload }
}

const input = { origin: { lat: 0, lon: 0 }, profile: "bike", distanceMeters: 2_000, seed: 7 } as const

function unusableTrip() {
  return Response.json({
    trip: { summary: { length: 0, time: 0 }, legs: [{ shape: encode6([origin]) }] },
  })
}

test("bike fallback uses Valhalla's return geometry, distance, duration and elevation", async (t) => {
  const returnPoint = { lat: 0.002, lng: 0.001 }
  stubValhalla(t, ({ locations, costing }) => {
    if (locations[1].type !== "break") return unusableTrip()
    assert.equal(costing, "bicycle")
    assert.equal(locations.length, 3)
    assert.deepEqual(locations[2], locations[0])
    const turnaround = { lat: locations[1].lat, lng: locations[1].lon }
    return Response.json({
      trip: {
        summary: { length: 2, time: 470 },
        legs: [
          { shape: encode6([origin, turnaround]), elevation: [150, 100] },
          { shape: encode6([turnaround, returnPoint, origin]), elevation: [100, 180, 150] },
        ],
      },
    })
  })

  const { status, payload } = await requestLoop(input)
  assert.equal(status, 200)
  const { routes } = LoopResponseSchema.parse(payload)
  for (const route of routes) {
    assert.equal(route.distanceMeters, 2_000)
    assert.equal(route.durationSeconds, 470)
    assert.equal(route.elevationGainMeters, 80)
    const shape = decodePolyline(route.polyline)
    assert.deepEqual(shape, [origin, shape[1], returnPoint, origin])
  }
})

test("an outbound-only response cannot become a round trip", async (t) => {
  const [seed] = generateLineSeeds(origin, 2_000, 1, () => 0.5)
  stubValhalla(t, () => Response.json({
    trip: {
      summary: { length: 1, time: 235 },
      legs: [{ shape: encode6([origin, seed.vias[0].point]) }],
    },
  }))
  assert.equal(await routeCandidate({ ...context, budget: createBudget() }, seed), null)
})

for (const stage of ["alternative-start", "out-and-back"]) {
  test(`${stage} upstream outage returns 502 when no route has been saved`, async (t) => {
    stubValhalla(t, ({ locations }) => {
      const failed = stage === "alternative-start"
        ? locations[0].lat !== 0 || locations[0].lon !== 0
        : locations[1].type === "break"
      if (failed) return Response.json({}, { status: 503 })
      if (stage === "alternative-start") return Response.json({}, { status: 400 })
      return unusableTrip()
    })
    const { status } = await requestLoop(input)
    assert.equal(status, 502)
  })
}

function square({ lat, lng }: GeoPoint): GeoPoint[] {
  return [
    { lat, lng },
    { lat, lng: lng + 0.004 },
    { lat: lat + 0.004, lng: lng + 0.004 },
    { lat: lat + 0.004, lng },
    { lat, lng },
  ]
}

test("distance refinement scales and routes from each fallback seed's start", async (t) => {
  const requests: ValhallaRouteRequest["locations"][] = []
  stubValhalla(t, ({ locations }) => {
    const [{ lat, lon }] = locations
    if (lat === 0 && lon === 0) return Response.json({}, { status: 400 })
    if (locations[1].type === "break") return Response.json({}, { status: 503 })
    requests.push(locations)
    return Response.json({
      trip: {
        summary: { length: 2.6, time: 650 },
        legs: [{ shape: encode6(square({ lat, lng: lon })) }],
      },
    })
  })

  const result = await searchLoops(
    { ...context, budget: createBudget() }, mulberry32(7), 4, createRouteMatcher(origin)
  )
  assert.ok(result.refinedCount > 0)
  assert.ok(result.stoppedEarly)
  assert.ok(result.ranked.length > 0)
  const corrections = result.ranked.filter(({ seed }) => seed.correction !== 1)
  assert.equal(corrections.length, result.refinedCount)
  for (const { seed } of corrections) {
    const previous = result.ranked.find(({ seed: original }) =>
      seed.id.startsWith(`${original.id}~`) &&
      seed.origin === original.origin
    )
    assert.ok(previous)
    for (const [index, via] of seed.vias.entries()) {
      const expectedRadius = previous.seed.vias[index].radiusMeters * 2 / 2.6
      assert.ok(Math.abs(distanceBetween(seed.origin, via.point) - expectedRadius) < 0.01)
    }
    assert.ok(requests.some(([start, via]) =>
      start.lat === seed.origin.lat && start.lon === seed.origin.lng &&
      via.lat === seed.vias[0].point.lat && via.lon === seed.vias[0].point.lng
    ))
  }
})

test("route matching compares the same ground across candidate starts", () => {
  const match = createRouteMatcher(origin)
  const candidate = (shape: GeoPoint[]) => ({ shape, distanceMeters: 2_000 }) as Candidate
  const first = candidate(square(origin))
  assert.ok(match(first, candidate(square({ lat: 0, lng: 0.00001 }))))
  assert.equal(match(first, candidate(square({ lat: 0, lng: 0.02 }))), false)
  assert.ok(match(first, candidate([...first.shape].reverse())))
})

const intersectionOptions = {
  cellSize: 10,
  touchMeters: 2,
  minTouchAngleDegrees: 20,
  minTouchSeparationMeters: 10,
  clusterMeters: 2,
  closureExclusionMeters: 2,
}

test("a near-touch counts on either side of a spatial cell boundary", () => {
  for (const shift of [0, 2]) {
    const points = [
      { x: 9 + shift, y: -30 },
      { x: 9 + shift, y: 30 },
      { x: 30 + shift, y: 30 },
      { x: 30 + shift, y: 0 },
      { x: 10 + shift, y: 0 },
    ]
    assert.equal(countSelfIntersections(
      { points, cumulative: [0, 60, 81, 111, 131], length: 131 },
      intersectionOptions
    ), 1)
  }
})

test("open outbound crossings count while return crossings are excluded from line analysis", () => {
  const outbound = [
    origin,
    { lat: 0.004, lng: 0.004 },
    { lat: 0.004, lng: 0 },
    { lat: 0, lng: 0.004 },
  ]
  assert.equal(analyseRoute(outbound).selfIntersections, 1)

  const full = [...outbound, origin]
  assert.equal(analyseRoute(full).selfIntersections, 1)
  assert.equal(analyseRoute(full, outbound.slice(0, 2)).selfIntersections, 0)
  assert.equal(analyseRoute(square(origin)).selfIntersections, 0)
})
