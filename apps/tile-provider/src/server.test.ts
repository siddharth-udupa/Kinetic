import assert from "node:assert/strict"
import { randomBytes } from "node:crypto"
import { once } from "node:events"
import { get, type IncomingMessage } from "node:http"
import { buffer } from "node:stream/consumers"
import { test, type TestContext } from "node:test"
import { brotliDecompressSync, gunzipSync, gzipSync } from "node:zlib"
import type { MbtilesDb, MbtilesMetadata } from "@repo/tiles"
import { buildServer } from "./server.js"

const metadata: MbtilesMetadata = {
  format: "pbf",
  minzoom: 4,
  maxzoom: 14,
  vectorLayers: Array.from({ length: 100 }, (_, i) => ({ id: `layer-${i}` })),
}

async function startServer(t: TestContext, tileData?: Buffer) {
  const db = {
    query: { tiles: { findFirst: () => tileData && { tileData } } },
  } as unknown as MbtilesDb
  const server = buildServer({ db, metadata, version: "test" }).listen(0, "127.0.0.1")
  t.after(() => server.close())
  await once(server, "listening")
  const address = server.address()
  assert.ok(address && typeof address !== "string")

  // Read wire bytes directly. Fetch transparently inflates gzip and Brotli.
  return async (path: string, headers: Record<string, string> = {}) => {
    const req = get({ host: "127.0.0.1", port: address.port, path, headers })
    const [res] = await once(req, "response") as [IncomingMessage]
    return { status: res.statusCode, headers: res.headers, body: await buffer(res) }
  }
}

test("metadata negotiates compression and revalidates cached representations", async t => {
  const request = await startServer(t)
  const plain = await request("/metadata")
  assert.equal(plain.status, 200)
  assert.equal(plain.headers["content-encoding"], undefined)
  assert.match(plain.headers.vary ?? "", /accept-encoding/i)
  assert.deepEqual(JSON.parse(plain.body.toString()), metadata)

  const refused = await request("/metadata", { "accept-encoding": "br;q=0, gzip;q=0" })
  assert.equal(refused.headers["content-encoding"], undefined)
  assert.deepEqual(refused.body, plain.body)

  for (const [encoding, decode] of [["gzip", gunzipSync], ["br", brotliDecompressSync]] as const) {
    const headers = { "accept-encoding": encoding }
    const res = await request("/metadata", headers)
    assert.equal(res.status, 200)
    assert.equal(res.headers["content-encoding"], encoding)
    assert.match(res.headers.vary ?? "", /accept-encoding/i)
    assert.ok(res.body.length < plain.body.length)
    assert.deepEqual(decode(res.body), plain.body)

    assert.ok(res.headers.etag)
    const cached = await request("/metadata", { ...headers, "if-none-match": res.headers.etag })
    assert.equal(cached.status, 304)
    assert.equal(cached.body.length, 0)
    assert.match(cached.headers.vary ?? "", /accept-encoding/i)
  }
})

test("health keeps its small JSON body uncompressed", async t => {
  const request = await startServer(t)
  const res = await request("/health", { "accept-encoding": "br, gzip" })
  assert.equal(res.status, 200)
  assert.equal(res.headers["content-encoding"], undefined)
  assert.deepEqual(JSON.parse(res.body.toString()), {
    status: "ok", format: "pbf", minzoom: 4, maxzoom: 14,
  })
})

test("tiles preserve the stored gzip bytes, CORS and six-hour cache policy", async t => {
  const tile = gzipSync(randomBytes(2048))
  const request = await startServer(t, tile)
  const res = await request("/tiles/4/11/7.pbf", {
    origin: "https://example.org",
    "accept-encoding": "br, gzip",
  })
  assert.equal(res.status, 200)
  assert.equal(res.headers["access-control-allow-origin"], "*")
  assert.equal(res.headers["content-encoding"], "gzip")
  assert.equal(res.headers["content-type"], "application/vnd.mapbox-vector-tile")
  assert.equal(res.headers["cache-control"], "public, max-age=21600")
  assert.deepEqual(res.body, tile)

  assert.ok(res.headers.etag)
  const cached = await request("/tiles/4/11/7", { "if-none-match": res.headers.etag })
  assert.equal(cached.status, 304)
  assert.equal(cached.body.length, 0)
})

test("missing and invalid tiles retain their errors on conditional requests", async t => {
  const request = await startServer(t)
  const headers = { "if-none-match": "*" }
  assert.equal((await request("/tiles/4/11/7", headers)).status, 404)
  assert.equal((await request("/tiles/4/16/7", headers)).status, 400)
})
