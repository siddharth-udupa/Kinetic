import assert from "node:assert/strict"
import { test, type TestContext } from "node:test"
import { encodePolyline } from "@repo/gpx"
import { ValhallaError, type ValhallaLocation } from "../valhalla/index.js"
import { CANDIDATE_CONCURRENCY } from "./config.js"
import { generateLoop } from "./generate.js"

const input = { origin: { lat: 0, lon: 0 }, profile: "foot", distanceMeters: 1_000, seed: 7 } as const

function stubRouter(t: TestContext, reply: (start: ValhallaLocation) => Response) {
  t.mock.method(console, "log", () => {})
  t.mock.method(console, "error", () => {})
  t.mock.method(globalThis, "fetch", async (_url: string, init: RequestInit) =>
    reply(JSON.parse(String(init.body)).locations[0])
  )
}

function disconnected() {
  return Response.json({ error_code: 442 }, { status: 400 })
}

test("an isolated 503 among disconnected routes still allows a nearby start", async t => {
  let calls = 0
  stubRouter(t, ({ lat, lon }) => {
    if (++calls === 1) return Response.json({}, { status: 503 })
    if (lat === 0 && lon === 0) return disconnected()
    // 250 m sides near the equator, encoded at Valhalla precision.
    const shape = encodePolyline([[0, 0], [0, 1], [1, 1], [1, 0], [0, 0]].map(([x, y]) => ({
      lat: (lat + y * 0.00225) * 10, lng: (lon + x * 0.00225) * 10,
    })))
    return Response.json({ trip: { summary: { length: 1, time: 720 }, legs: [{ shape }] } })
  })
  const result = await generateLoop(input)
  assert.equal(result.routes.length, 1)
  assert.ok(!result.warnings.some(warning => warning.includes("Stopped early")))
})

test("an isolated timeout survives later disconnected batches when no route is usable", async t => {
  let calls = 0
  let triedNearby = false
  stubRouter(t, ({ lat, lon }) => {
    if (++calls === 1) throw new DOMException("Timed out", "TimeoutError")
    if (lat !== 0 || lon !== 0) triedNearby = true
    return disconnected()
  })
  await assert.rejects(generateLoop(input), error => error instanceof ValhallaError && error.code === "timeout")
  assert.ok(triedNearby)
})

test("a full wave of 503s stops the search before another batch", async t => {
  let calls = 0
  stubRouter(t, () => {
    calls++
    return Response.json({}, { status: 503 })
  })
  await assert.rejects(generateLoop(input), error => error instanceof ValhallaError && error.statusCode === 503)
  assert.equal(calls, CANDIDATE_CONCURRENCY)
})
