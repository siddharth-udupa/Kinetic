import assert from "node:assert/strict"
import { once } from "node:events"
import { test } from "node:test"
import { decodePolyline } from "@repo/gpx"
import { LoopResponseSchema } from "@repo/validation"
import type { Request, Response as ExpressResponse } from "express"
import { distanceBetween } from "../geo/point.js"
import { errorHandler } from "./error-handler.js"
import { health } from "./health.js"
import { buildServer } from "./index.js"

test("an internal syntax error is a server failure", t => {
  t.mock.method(console, "error", () => {})
  let status = 0
  const res = {
    locals: { requestId: "syntax" },
    status(code: number) { status = code; return this },
    json() {},
  } as unknown as ExpressResponse
  errorHandler(new SyntaxError("internal"), {} as Request, res, () => {})
  assert.equal(status, 500)
})

test("health rejects malformed status data without echoing upstream error details", async t => {
  t.mock.method(console, "log", () => {})
  const replies = [
    Response.json({ version: "test", tileset_last_modified: "bad" }),
    Response.json({ error: "private upstream details" }, { status: 503 }),
  ]
  t.mock.method(globalThis, "fetch", async () => replies.shift())
  const res = {
    locals: { requestId: "status" },
    status(code: number) { assert.equal(code, 503); return this },
    json(data: unknown) { assert.doesNotMatch(JSON.stringify(data), /private upstream details/) },
  }
  for (let i = 0; i < 2; i++) await health({} as Request, res as unknown as ExpressResponse)
})

test("live HTTP routing preserves correlation, rejects invalid bodies and returns usable loops", {
  skip: process.env.TEST_VALHALLA !== "1",
}, async t => {
  const server = buildServer().listen(0, "127.0.0.1")
  t.after(() => server.close())
  await once(server, "listening")
  const address = server.address()
  assert.ok(address && typeof address !== "string")
  const base = `http://127.0.0.1:${address.port}`
  const status = await fetch(`${base}/health`, { headers: { "x-request-id": "bad id" } })
  assert.equal(status.status, 200)
  assert.match(status.headers.get("x-request-id") ?? "", /^[a-f0-9-]{36}$/)
  assert.equal((await status.json()).valhalla.reachable, true)

  const post = (body: string, encoding = "identity") => fetch(`${base}/loop`, {
    method: "POST",
    headers: { "content-type": "application/json", "x-request-id": "http-test", "content-encoding": encoding },
    body,
  })
  for (const [body, expected, encoding] of [
    ["{", 400], ["{}", 400], ["{}", 415, "invalid"], [" ".repeat(256 * 1024 + 1), 413],
  ] as const) {
    const response = await post(body, encoding)
    assert.equal(response.status, expected)
    assert.equal(response.headers.get("x-request-id"), "http-test")
    assert.ok((await response.json()).error)
  }

  const central = { lat: 12.9716, lon: 77.5946 }
  // These lakeside starts share a long approach road on the South India graph.
  const lake = { lat: 12.9215, lon: 77.6245 }
  for (const input of [
    { origin: central, distanceMeters: 10_000, profile: "bike", seed: 48213 },
    { origin: central, distanceMeters: 10_000, profile: "foot", seed: 48213 },
    { origin: lake, distanceMeters: 3_000, profile: "bike", seed: 12345 },
    { origin: lake, distanceMeters: 10_000, profile: "foot", seed: 12345 },
  ]) {
    const response = await post(JSON.stringify(input))
    const data = await response.json()
    assert.equal(response.status, 200, JSON.stringify(data))
    assert.equal(response.headers.get("cache-control"), "no-store")
    const result = LoopResponseSchema.parse(data)
    assert.equal(result.seed, input.seed)
    assert.equal(result.profile, input.profile)
    assert.equal(result.requestedDistanceMeters, input.distanceMeters)
    for (const [index, route] of result.routes.entries()) {
      assert.equal(route.rank, index + 1)
      assert.ok(Math.abs(route.distanceMeters - input.distanceMeters) <= input.distanceMeters * 0.2)
      assert.equal(route.selfIntersections, 0)
      assert.ok(route.repeatedRoadPercent <= 4)
      const points = decodePolyline(route.polyline)
      const pin = { lat: input.origin.lat, lng: input.origin.lon }
      assert.ok(distanceBetween(pin, points[0]) <= 1_001)
      // Allow for the two endpoints rounding independently to polyline5.
      assert.ok(distanceBetween(points[0], points[points.length - 1]) < 4)
    }
  }
})
