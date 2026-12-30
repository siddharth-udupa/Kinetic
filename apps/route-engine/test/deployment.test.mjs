import assert from "node:assert/strict"
import { once } from "node:events"
import { readFileSync } from "node:fs"
import test from "node:test"

// Run with plain Node. The tsx loader used by the source tests masks missing
// workspace modules in Vercel's JavaScript-only function.
const { outputDirectory } = JSON.parse(readFileSync(new URL("../vercel.json", import.meta.url)))
const entry = new URL(`../${outputDirectory}/app.mjs`, import.meta.url)
const request = globalThis.fetch

async function start(t, upstream) {
  process.env.VERCEL_ENV = "production"
  process.env.VALHALLA_URL = upstream
  process.env.PORT = "unused-by-vercel"
  const { default: app } = await import(`${entry}?test=${t.name}`)
  const server = app.listen(0, "127.0.0.1")
  t.after(() => server.close())
  await once(server, "listening")
  return `http://127.0.0.1:${server.address().port}`
}

test("the Vercel entry bundles workspace code and serves both planners without tsx", async t => {
  const source = readFileSync(entry, "utf8")
  assert.match(source, /from ["']express["']/)
  assert.doesNotMatch(source, /["']@repo\//)
  const base = await start(t, "  graph.example.test/routing/  ")
  const upstream = t.mock.method(globalThis, "fetch", async () => Response.json({
    trip: {
      summary: { length: 0.111, time: 90 },
      legs: [{ shape: "??o}@?", summary: { length: 0.111 } }],
    },
  }))
  const post = (path, body) => request(`${base}/${path}`, {
    method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body),
  })
  assert.equal((await post("loop", {})).status, 400)
  const path = await post("path", {
    profile: "foot", closed: false, points: [{ lat: 0, lng: 0 }, { lat: 0.001, lng: 0 }],
  })
  assert.equal(path.status, 200)
  assert.deepEqual((await path.json()).legs, [{ shape: "??gE?", distance: 111 }])
  assert.equal(upstream.mock.calls[0].arguments[0], "https://graph.example.test/routing/route")
})

test("a missing deployed graph leaves health available without calling localhost", async t => {
  t.mock.method(console, "error", () => {})
  const upstream = t.mock.method(globalThis, "fetch", async () => Response.json({}))
  const base = await start(t, "")
  const health = await request(`${base}/health`)
  assert.equal(health.status, 503)
  assert.equal((await health.json()).valhalla.reachable, false)
  assert.equal(upstream.mock.callCount(), 0)
})
