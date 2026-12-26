import assert from "node:assert/strict"
import { EventEmitter } from "node:events"
import { test, type TestContext } from "node:test"
import { decodePolyline, encodePolyline } from "@repo/gpx"
import {
  LoopResponseSchema,
  MAX_LOOP_ROUTES,
  type LoopRequest,
} from "@repo/validation"
import type { Request, Response as ExpressResponse } from "express"
import {
  countSelfIntersections, distanceBetween, distanceToShape, projectShape,
  shapeLength, shoelaceArea, type GeoPoint,
} from "../geo/index.js"
import { errorHandler } from "../server/error-handler.js"
import { loop } from "../server/loop.js"
import type { ValhallaRouteRequest } from "../valhalla/index.js"
import { createBudget } from "./budget.js"
import { routeCandidate } from "./candidate.js"
import {
  ALTERNATIVE_START_COUNT, ALTERNATIVE_START_SEEDS, CANDIDATE_CONCURRENCY, CANDIDATE_COUNT,
  MAX_CONTINUOUS_REPEAT_METERS, MAX_VALHALLA_CALLS, MIN_ATTEMPT_TIMEOUT_MS,
} from "./config.js"
import { analyseRoute, createRouteMatcher } from "./quality.js"
import { mulberry32 } from "./random.js"
import { searchLoops } from "./search.js"
import { generateCandidateSeeds } from "./shapes.js"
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

async function requestLoop(body: LoopRequest, events = new EventEmitter()) {
  let status = 200
  let payload: unknown
  const request = { body } as Request
  const response = {
    locals: { requestId: "regression" },
    once: events.once.bind(events),
    set() { return this },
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

function trip(shape: GeoPoint[], length = 2, time = 470, elevation = [100, 120]) {
  return Response.json({
    trip: { summary: { length, time }, legs: [{ shape: encode6(shape), elevation }] },
  })
}

function withSpur(shape: GeoPoint[]): GeoPoint[] {
  const [start, next] = shape
  const junction = { lat: start.lat, lng: (start.lng + next.lng) / 2 }
  return [start, junction, { ...junction, lat: junction.lat - 0.0009 }, junction, ...shape.slice(1)]
}

for (const profile of ["bike", "foot"] as const) {
  test(`${profile} reroutes around a side street and returns the new trip's metrics`, async (t) => {
    const clean = square(origin)
    const spur = withSpur(clean)
    let repairs = 0
    stubValhalla(t, ({ locations, costing }) => {
      assert.equal(costing, profile === "bike" ? "bicycle" : "pedestrian")
      assert.deepEqual(locations[0], locations.at(-1))
      const vias = locations.slice(1, -1)
      assert.ok(vias.every((via) => via.type === "through"))
      if (vias.length === 3 && vias.every((via, i) =>
        distanceBetween({ lat: via.lat, lng: via.lon }, clean[i + 1]) < 2
      )) {
        repairs++
        return trip(clean, 1.78, 420, [100, 150, 130, 160])
      }
      return trip(spur)
    })
    const { status, payload } = await requestLoop({ ...input, profile })
    assert.equal(status, 200)
    assert.equal(repairs, 1)
    const { routes } = LoopResponseSchema.parse(payload)
    assert.equal(routes.length, 1)
    assert.deepEqual(decodePolyline(routes[0].polyline), clean)
    assert.equal(routes[0].distanceMeters, 1780)
    assert.equal(routes[0].durationSeconds, 420)
    assert.equal(routes[0].elevationGainMeters, 80)
  })
}

test("a spur that survives every reroute yields the existing no_candidate error", async (t) => {
  stubValhalla(t, ({ locations }) => trip(withSpur(square({ lat: locations[0].lat, lng: locations[0].lon }))))
  const { status, payload } = await requestLoop(input)
  assert.equal(status, 422)
  assert.equal((payload as { code: string }).code, "no_candidate")
})

test("an outbound-only response cannot become a round trip", async (t) => {
  const [seed] = generateCandidateSeeds(origin, 2_000, 1, () => 0.5)
  stubValhalla(t, () => Response.json({
    trip: {
      summary: { length: 1, time: 235 },
      legs: [{ shape: encode6([origin, seed.vias[0].point]) }],
    },
  }))
  assert.equal(await routeCandidate({ ...context, budget: createBudget() }, seed), null)
})

test("an upstream outage at an alternative start returns 502 without a saved loop", async (t) => {
  stubValhalla(t, ({ locations }) => Response.json({ error_code: 442 }, {
    status: locations[0].lat === 0 && locations[0].lon === 0 ? 400 : 503,
  }))
  assert.equal((await requestLoop(input)).status, 502)
})

test("an optional batch outage preserves an accepted loop", async (t) => {
  let calls = 0
  stubValhalla(t, () => ++calls <= 16 ? trip(square(origin)) : Response.json({}, { status: 503 }))
  const { status, payload } = await requestLoop(input)
  assert.equal(status, 200)
  const { routes, warnings } = LoopResponseSchema.parse(payload)
  assert.equal(routes.length, 1)
  assert.ok(warnings.some((warning) => warning.includes("Stopped early")))
})

test("a wider snap is attempted once only for missing road access and within budget", async t => {
  const [seed] = generateCandidateSeeds(origin, 2_000, 1, mulberry32(7))
  const radii: number[] = []
  stubValhalla(t, ({ locations }) => {
    radii.push(locations[1].radius ?? 0)
    return Response.json({ error_code: 171 }, { status: 400 })
  })
  const budget = createBudget()
  await assert.rejects(routeCandidate({ ...context, budget }, seed), { rejection: "no_access" })
  assert.equal(radii.length, 2)
  assert.ok(radii[1] > radii[0])

  budget.calls = MAX_VALHALLA_CALLS - 1
  await assert.rejects(routeCandidate({ ...context, budget }, seed), { rejection: "no_access" })
  assert.equal(radii.length, 3)
  assert.equal(budget.calls, MAX_VALHALLA_CALLS)

  budget.calls = 0
  budget.deadline = performance.now() + MIN_ATTEMPT_TIMEOUT_MS - 1
  assert.equal(await routeCandidate({ ...context, budget }, seed), null)
  assert.equal(radii.length, 3)
})

test("disconnected roads skip relaxed retries and router configuration failures surface as 502", async t => {
  let calls = 0
  let code = 442
  stubValhalla(t, () => {
    calls++
    return Response.json({ error_code: code, error: "private routing details" }, { status: 400 })
  })
  assert.equal((await requestLoop(input)).status, 422)
  assert.equal(calls, CANDIDATE_COUNT + ALTERNATIVE_START_COUNT * ALTERNATIVE_START_SEEDS)
  calls = 0
  code = 130
  const result = await requestLoop(input)
  assert.equal(result.status, 502)
  assert.doesNotMatch(JSON.stringify(result.payload), /private routing details/)
  assert.equal(calls, CANDIDATE_CONCURRENCY)
})

test("malformed upstream trips and invalid polyline6 values are gateway errors", async t => {
  const good = { summary: { length: 2, time: 10 }, legs: [{ shape: encode6(square(origin)) }] }
  let reply: unknown
  stubValhalla(t, () => Response.json({ trip: reply }))
  for (const bad of [
    { legs: good.legs },
    { ...good, summary: { length: "2", time: 10 } },
    { ...good, summary: { length: 2, time: -10 } },
    { ...good, legs: [null] },
    { ...good, legs: [...good.legs, ...good.legs] },
    { ...good, legs: [{ ...good.legs[0], elevation: [null, 3000] }] },
    ...["??_", "_______??", "\u007f??", encode6([{ lat: 91, lng: 0 }])].map(shape => (
      { ...good, legs: [{ shape }] }
    )),
  ]) {
    reply = bad
    const result = await requestLoop(input)
    assert.equal(result.status, 502)
    assert.equal((result.payload as { code: string }).code, "invalid_response")
  }
})

test("disconnects abort every worker and release capacity for subsequent loops", async t => {
  t.mock.method(console, "log", () => {})
  t.mock.method(console, "error", () => {})
  const signals: AbortSignal[] = []
  t.mock.method(globalThis, "fetch", (_url: string, { signal }: { signal: AbortSignal }) => {
    signals.push(signal)
    return new Promise<Response>((_, reject) => {
      signal.addEventListener("abort", () => reject(signal.reason), { once: true })
    })
  })
  const first = new EventEmitter()
  const second = new EventEmitter()
  const pending = [requestLoop(input, first), requestLoop(input, second)]
  assert.equal((await requestLoop(input)).status, 429)
  first.emit("close")
  second.emit("close")
  for (const { payload } of await Promise.all(pending)) assert.equal(payload, undefined)
  assert.equal(signals.length, 2 * CANDIDATE_CONCURRENCY)
  assert.ok(signals.every(signal => signal.aborted))

  stubValhalla(t, () => trip(square(origin)))
  assert.equal((await requestLoop(input)).status, 200)
})

function square({ lat, lng }: GeoPoint): GeoPoint[] {
  return [
    { lat, lng },
    { lat, lng: lng + 0.004 },
    { lat: lat + 0.004, lng: lng + 0.004 },
    { lat: lat + 0.004, lng },
    { lat, lng },
  ]
}

test("one request can return six clean distinct loops ranked best first", async (t) => {
  const clean = Array.from({ length: MAX_LOOP_ROUTES + 1 }, (_, index) => {
    const angle = index * 2 * Math.PI / (MAX_LOOP_ROUTES + 1)
    return square(origin).map(({ lat, lng }) => ({
      lat: lat * Math.cos(angle) - lng * Math.sin(angle),
      lng: lat * Math.sin(angle) + lng * Math.cos(angle),
    }))
  })
  let calls = 0
  stubValhalla(t, () => {
    const index = calls++
    // The first batch supplies three usable loops and duplicates. The extra
    // options and the backtracking loop only appear in the second batch.
    if (index < 3) return trip(clean[index])
    if (index < CANDIDATE_COUNT) return trip(clean[0])
    if (index === CANDIDATE_COUNT) return trip(withSpur(clean[0]))
    return trip(clean[index - CANDIDATE_COUNT + 2] ?? clean[0])
  })

  const { status, payload } = await requestLoop(input)
  assert.equal(status, 200)
  const result = LoopResponseSchema.parse(payload)
  const { routes } = result
  assert.equal(routes.length, MAX_LOOP_ROUTES)
  assert.equal(LoopResponseSchema.safeParse({ ...result, routes: [routes[0], routes[0]] }).success, false)
  assert.equal(LoopResponseSchema.safeParse({
    ...result, routes: [{ ...routes[0], durationSeconds: -1 }],
  }).success, false)
  assert.equal(new Set(routes.map(({ polyline }) => polyline)).size, MAX_LOOP_ROUTES)
  for (const [index, route] of routes.entries()) {
    assert.equal(route.rank, index + 1)
    if (index > 0) assert.ok(routes[index - 1].score <= route.score)
    const quality = analyseRoute(decodePolyline(route.polyline))
    assert.ok(quality.longestRepeatMeters <= MAX_CONTINUOUS_REPEAT_METERS)
  }
})

test("the offset warning identifies a distant alternative even when the top route starts at the pin", async t => {
  const shifted = square({ lat: -0.002, lng: -0.002 })
  let calls = 0
  stubValhalla(t, () => calls++ % 2 ? trip(shifted, 1.9) : trip(square(origin)))
  const { payload } = await requestLoop(input)
  const { routes, warnings } = LoopResponseSchema.parse(payload)
  assert.equal(routes.length, 2)
  assert.ok(warnings.some(warning => warning.startsWith("Route 2 starts about")))
})

test("distance refinement scales and routes from each fallback seed's start", async (t) => {
  const requests: ValhallaRouteRequest["locations"][] = []
  stubValhalla(t, ({ locations }) => {
    const [{ lat, lon }] = locations
    if (lat === 0 && lon === 0) return Response.json({ error_code: 442 }, { status: 400 })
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

test("a figure-eight fails the crossing check and a square passes", () => {
  const outbound = [
    origin,
    { lat: 0.004, lng: 0.004 },
    { lat: 0.004, lng: 0 },
    { lat: 0, lng: 0.004 },
  ]
  assert.equal(analyseRoute(outbound).selfIntersections, 1)

  const full = [...outbound, origin]
  assert.equal(analyseRoute(full).selfIntersections, 1)
  assert.equal(analyseRoute(square(origin)).selfIntersections, 0)
})

test("a short circuit across the antimeridian stays local in every projection", () => {
  const shape = square({ lat: 0, lng: 179.998 }).map(({ lat, lng }) => ({
    lat, lng: lng > 180 ? lng - 360 : lng,
  }))
  const open = shape.slice(0, -1)
  assert.ok(Math.abs(projectShape(open).length - shapeLength(open)) < 0.01)
  assert.ok(Math.abs(shoelaceArea(shape) - shoelaceArea(square(origin))) < 0.01)
  assert.ok(distanceToShape({ lat: 0, lng: 180 }, shape) < 0.01)
  assert.ok(distanceToShape(origin, shape) > 1_000_000)
  assert.equal(generateCandidateSeeds({ lat: 0, lng: 180 }, 80_000, 16, mulberry32(7)).length, 16)
})

test("starting along a straight road does not add overlap at the finish", () => {
  const middle = { lat: 0.002, lng: 0 }
  const route = [middle, ...square(origin).slice(0, -1), middle]
  assert.equal(analyseRoute(route).repeatedRoadMeters, 0)
})

test("revisiting a junction near the start still counts as a crossing", () => {
  const junction = { lat: 0, lng: 0.0002 }
  const route = [
    origin, junction, { lat: 0.002, lng: 0.0002 }, { lat: 0.002, lng: 0.003 },
    { lat: 0, lng: 0.003 }, junction, { lat: -0.002, lng: 0.0002 },
    { lat: -0.002, lng: -0.002 }, { lat: 0, lng: -0.002 }, origin,
  ]
  assert.equal(analyseRoute(route).selfIntersections, 1)
})

test("a 200 m out-and-back in a 10 km loop is detected at a via or at the start", () => {
  const clean = square(origin).map(({ lat, lng }) => ({ lat: lat * 5.6, lng: lng * 5.6 }))
  const spur = withSpur(clean)
  const junction = spur[1]
  const halfway = { ...junction, lat: junction.lat - 0.00045 }
  spur.splice(2, 0, halfway)
  spur.splice(4, 0, halfway)
  for (let index = 0; index < spur.length - 1; index++) {
    const route = [...spur.slice(index, -1), ...spur.slice(0, index + 1)]
    const quality = analyseRoute(route)
    assert.ok(quality.repeatedRoadFraction < 0.04)
    assert.ok(quality.longestRepeatMeters > 50, `missed spur from start vertex ${index}`)
  }
  assert.ok(analyseRoute(clean).longestRepeatMeters < 50)
})

test("a short turnaround across a median is a backtrack", () => {
  const shape = [
    origin,
    { lat: 0, lng: 0.002 },
    { lat: 0.00009, lng: 0.002 },
    { lat: 0.00009, lng: 0 },
  ]
  assert.ok(analyseRoute(shape).longestRepeatMeters > 50)
})

test("parallel paths separated by a longer circuit are not a sustained backtrack", () => {
  const shape = [
    origin, { lat: 0, lng: 0.002 }, { lat: -0.003, lng: 0.004 },
    { lat: 0.003, lng: 0.004 }, { lat: 0.00009, lng: 0.002 },
    { lat: 0.00009, lng: 0 }, { lat: 0.003, lng: -0.002 },
    { lat: -0.003, lng: -0.002 }, origin,
  ]
  assert.ok(analyseRoute(shape).longestRepeatMeters < 50)
})
