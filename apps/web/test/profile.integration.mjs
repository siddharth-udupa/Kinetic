// Opt in via run_testdb from apps/web. Exercise the actual handler and Better Auth cookie.
import assert from "node:assert/strict"
import { randomBytes, randomUUID } from "node:crypto"
import { createRequire } from "node:module"
import test from "node:test"

const require = createRequire(import.meta.url)
const { NextRequest } = require("next/server")
const base = "http://127.0.0.1:3196"
process.env.BETTER_AUTH_URL = base
process.env.BETTER_AUTH_SECRET = randomBytes(48).toString("hex")

test("private profile handlers require the same session through reads and filters", async t => {
  const url = new URL(process.env.DATABASE_URL)
  assert.ok(["postgres:", "postgresql:"].includes(url.protocol) && url.hostname === "127.0.0.1"
    && (url.port || "5432") === "5432" && url.pathname === "/testdb" && url.username === "agent_test"
    && !url.search && !url.hash, "Use run_testdb")
  const { db, CreateActivity } = require("@repo/db")
  t.after(() => db.$client.end())
  const identity = await db.$client.query("SELECT current_database(), current_user")
  assert.deepEqual(identity.rows, [{ current_database: "testdb", current_user: "agent_test" }])
  const { auth } = require("../lib/auth.ts")
  const { GET: header } = require("../app/api/profile/route.ts")
  const { GET: progress } = require("../app/api/profile/progress/route.ts")
  const { GET: activities } = require("../app/api/profile/activities/route.ts")
  const { GET: records } = require("../app/api/profile/records/route.ts")
  const { GET: streak } = require("../app/api/activities/streak/route.ts")
  const email = `${randomUUID()}@example.invalid`
  try {
    const response = await auth.api.signUpEmail({
      body: { email, name: "Profile fixture", password: randomBytes(24).toString("hex") }, asResponse: true,
    })
    assert.equal(response.status, 200)
    const { user } = await response.json()
    const cookie = response.headers.getSetCookie().map(value => value.split(";")[0]).join("; ")
    const request = (search = "", headers = { cookie }) => new NextRequest(`${base}/api/profile${search}`, { headers })
    for (const read of [header, progress, activities, streak, records]) {
      assert.equal((await read(request("", {}))).status, 401)
      assert.equal((await read(request("", { cookie, "x-page-account": "different" }))).status, 403)
      const valid = await read(request())
      assert.equal(valid.status, 200)
      assert.equal(valid.headers.get("cache-control"), "private, no-store")
    }
    assert.equal((await progress(request("?timeZone=Mars"))).status, 400)
    assert.equal((await activities(request("?userId=another"))).status, 400)
    assert.equal((await activities(request("?week=2026-10-06"))).status, 400)
    const row = await CreateActivity({
      userId: user.id, title: "Example", type: "run", distance: 5000, duration: 1900, elevationGain: 10,
      elevationLoss: 5, startTime: new Date(Date.now() - 3600000),
    })
    const info = await (await header(request())).json()
    assert.equal(info.activityCount, 1)
    assert.equal("email" in info, false)
    const stats = await (await progress(request("?timeZone=Asia%2FKolkata"))).json()
    assert.equal(stats.groups[0].distance, 5000)
    const history = await (await activities(request("?sport=run&q=example"))).json()
    assert.equal(history.items[0].id, row.activityId)
    assert.equal("encodedPolyline" in history.items[0], false)
    assert.equal((await (await activities(request("?sport=walk"))).json()).total, 0)
    assert.equal((await records(request("?activityId=invalid"))).status, 400)
    const own = await (await records(request(`?activityId=${row.activityId}`))).json()
    assert.deepEqual(own.map(entry => entry.kind), ["longest", "climb"])
    assert.deepEqual(await (await records(request(`?activityId=${randomUUID()}`))).json(), [])
  } finally {
    await db.$client.query('DELETE FROM "user" WHERE email = $1', [email])
  }
})
