import assert from "node:assert/strict"
import { once } from "node:events"
import { get } from "node:http"
import { buffer } from "node:stream/consumers"
import test from "node:test"
import { brotliDecompressSync, gunzipSync } from "node:zlib"

// Run against the Compose HTTP port. Node's fetch would hide the wire bytes.
async function request(path, headers = {}) {
  const req = get({
    host: "127.0.0.1",
    port: process.env.WEB_HTTP_PORT ?? 3000,
    path,
    headers,
    signal: AbortSignal.timeout(10_000),
  })
  const [res] = await once(req, "response")
  return { status: res.statusCode, headers: res.headers, body: await buffer(res) }
}

test("Compose serves the same immutable asset in all three encodings", async () => {
  const home = await request("/", { "accept-encoding": "gzip" })
  assert.equal(home.status, 200)
  assert.equal(home.headers["x-powered-by"], undefined)
  assert.match(home.headers["cache-control"], /no-store/)
  assert.match(home.headers.vary, /\brsc\b/i)
  assert.equal(home.headers["content-encoding"], "gzip")
  const html = gunzipSync(home.body).toString()
  const path = html.match(/href="(\/_next\/static\/chunks\/[^"]+\.css)"/)?.[1]
  assert.ok(path, "expected a stylesheet from the current Next build")

  const plain = await request(path, { "accept-encoding": "br;q=0, gzip;q=0" })
  assert.equal(plain.status, 200)
  assert.equal(plain.headers["content-encoding"], undefined)
  assert.match(plain.headers.vary, /accept-encoding/i)
  for (const [accept, encoding, decode] of [
    ["gzip, deflate, br", "br", brotliDecompressSync],
    ["br;q=0, gzip", "gzip", gunzipSync],
  ]) {
    const headers = { "accept-encoding": accept }
    const response = await request(path, headers)
    assert.equal(response.status, 200)
    assert.equal(response.headers["content-encoding"], encoding)
    assert.match(response.headers["cache-control"], /immutable/)
    assert.match(response.headers.vary, /accept-encoding/i)
    assert.ok(response.body.length < plain.body.length)
    assert.deepEqual(decode(response.body), plain.body)
    const cached = await request(path, { ...headers, "if-none-match": response.headers.etag })
    assert.equal(cached.status, 304)
    assert.equal(cached.body.length, 0)
  }

  const range = await request(path, { range: "bytes=0-31", "accept-encoding": "br, gzip" })
  assert.equal(range.status, 206)
  assert.deepEqual(range.body, plain.body.subarray(0, 32))
})

test("missing files and protected routes keep Next's behavior", async () => {
  const missing = await request("/_next/static/chunks/missing.js", { "accept-encoding": "br" })
  assert.equal(missing.status, 404)
  assert.match(missing.headers["cache-control"], /no-store/)
  assert.equal(missing.headers["content-encoding"], undefined)
  const redirect = await request("/dashboard")
  assert.equal(redirect.status, 307)
  assert.equal(redirect.headers.location, "/auth?callbackUrl=%2Fdashboard")
})
