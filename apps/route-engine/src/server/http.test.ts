import assert from "node:assert/strict"
import { once } from "node:events"
import { type IncomingMessage, request } from "node:http"
import { buffer } from "node:stream/consumers"
import { test, type TestContext } from "node:test"
import { brotliDecompressSync, gunzipSync } from "node:zlib"
import { decodePolyline, encodePolyline } from "@repo/gpx"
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

async function listen(t: TestContext) {
  const server = buildServer().listen(0, "127.0.0.1")
  t.after(() => server.close())
  await once(server, "listening")
  const address = server.address()
  assert.ok(address && typeof address !== "string")
  return `http://127.0.0.1:${address.port}`
}

test("path responses negotiate compression without changing route data or compressing tiny errors", async t => {
  const base = await listen(t)
  const line = Array.from({ length: 3_001 }, (_, i) => ({ lat: 12 + i / 1e5, lng: 77 }))
  const points = [line[0], line.at(-1)]
  const body = JSON.stringify({ points, closed: false, profile: "foot" })
  const shape = encodePolyline(line.map(p => ({ lat: p.lat * 10, lng: p.lng * 10 })))
  t.mock.method(console, "log", () => {})
  t.mock.method(globalThis, "fetch", async () => Response.json({ trip: {
    summary: { length: 3.33, time: 2400 },
    legs: [{ shape, summary: { length: 3.33 } }],
  } }))

  // Read the wire bytes directly. Fetch would decompress them automatically.
  async function post(accept: string, payload = body) {
    const response = await new Promise<IncomingMessage>((resolve, reject) => {
      request(`${base}/path`, {
        method: "POST",
        headers: { "content-type": "application/json", "x-request-id": "wire", "accept-encoding": accept },
      }, resolve).on("error", reject).end(payload)
    })
    const { headers, statusCode } = response
    const bytes = await buffer(response)
    assert.equal(headers["x-request-id"], "wire")
    assert.equal(headers["cache-control"], "no-store")
    assert.equal(headers.etag, undefined)
    if (headers["content-length"]) assert.equal(Number(headers["content-length"]), bytes.length)
    return { headers, statusCode, bytes }
  }

  const plain = await post("identity")
  assert.equal(plain.statusCode, 200)
  assert.equal(plain.headers["content-encoding"], undefined)
  assert.deepEqual(JSON.parse(plain.bytes.toString()), {
    snapped: points, legs: [{ shape: encodePolyline(line), distance: 3330 }], distance: 3330, duration: 2400,
  })
  const excluded = await post("gzip;q=0, br;q=0")
  assert.equal(excluded.headers["content-encoding"], undefined)
  assert.deepEqual(excluded.bytes, plain.bytes)
  for (const [encoding, decompress] of [["gzip", gunzipSync], ["br", brotliDecompressSync]] as const) {
    const { headers, statusCode, bytes } = await post(encoding)
    assert.equal(statusCode, 200)
    assert.equal(headers["content-encoding"], encoding)
    assert.match(headers.vary ?? "", /\baccept-encoding\b/i)
    assert.ok(bytes.length < plain.bytes.length)
    assert.deepEqual(decompress(bytes), plain.bytes)
  }
  const small = await post("br, gzip", "{}")
  assert.equal(small.statusCode, 400)
  assert.equal(small.headers["content-encoding"], undefined)
  assert.deepEqual(JSON.parse(small.bytes.toString()), { error: "Invalid route points" })
})

test("live HTTP routing preserves correlation, rejects invalid bodies and returns usable loops", {
  skip: process.env.TEST_VALHALLA !== "1",
}, async t => {
  const base = await listen(t)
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
