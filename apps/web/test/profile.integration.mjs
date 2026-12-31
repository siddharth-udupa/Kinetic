// Opt in via run_testdb from apps/web. Exercise the actual handler and Better Auth cookie.
import assert from "node:assert/strict"
import { randomBytes, randomUUID } from "node:crypto"
import { createRequire } from "node:module"
import test from "node:test"
import sharp from "sharp"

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
  const { GET: header, PUT: edit } = require("../app/api/profile/route.ts")
  const { GET: progress } = require("../app/api/profile/progress/route.ts")
  const { GET: activities } = require("../app/api/profile/activities/route.ts")
  const { GET: records } = require("../app/api/profile/records/route.ts")
  const { GET: runs } = require("../app/api/profile/runs/route.ts")
  const { PUT: goal } = require("../app/api/profile/goals/route.ts")
  const { GET: rating, PUT: rate } = require("../app/api/profile/effort/route.ts")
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
    for (const read of [header, progress, activities, streak, records, runs]) {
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
    const write = (body, headers = { cookie }) => new NextRequest(`${base}/api/profile`, {
      method: "PUT", headers, body: typeof body === "string" ? body : JSON.stringify(body),
    })
    const { profileWrite, profileRead } = require("../app/api/profile/request.ts")
    const { z } = require("@repo/validation")
    const fail = async () => { throw new Error("query params: private biography") }
    const schema = z.object({})
    for (const operation of [profileRead(schema, fail)(request()), profileWrite(schema, fail)(write({}))]) {
      await assert.rejects(operation, error => error.message === "Profile operation failed" && !error.cause)
    }
    for (const handler of [rate, goal]) {
      assert.equal((await handler(write({}, {}))).status, 401)
      assert.equal((await handler(write({}, { cookie, "x-page-account": "another" }))).status, 403)
      assert.equal((await handler(write("{"))).status, 400)
      assert.equal((await handler(write("x".repeat(8193)))).status, 413)
    }
    const draft = {
      name: "A new name", bio: "Morning runs", username: `test_${randomUUID().slice(0, 8)}`,
      revision: 0, previousUsername: null,
    }
    assert.equal((await edit(write(draft, {}))).status, 401)
    assert.equal((await edit(write(draft, { cookie, "x-page-account": "another" }))).status, 403)
    assert.equal((await edit(write({ ...draft, userId: "another" }))).status, 400)
    assert.equal((await edit(write({ ...draft, avatar: "not a photo" }))).status, 422)
    assert.equal((await (await header(request())).json()).revision, 0)
    const source = await sharp({ create: { width: 50, height: 40, channels: 3, background: "white" } })
      .withMetadata().png().toBuffer()
    const first = await edit(write({ ...draft, avatar: source.toString("base64") }))
    assert.equal(first.status, 200)
    const saved = await (await header(request())).json()
    assert.equal(saved.name, draft.name)
    assert.equal(saved.username, draft.username)
    assert.equal(saved.bio, draft.bio)
    assert.equal(saved.revision, 1)
    assert.equal(saved.hasAvatar, true)
    assert.match(saved.image, /^data:image\/jpeg;base64,/)
    assert.equal((await edit(write(draft))).status, 409)
    assert.equal((await edit(write({ ...draft, revision: 1 }))).status, 409)
    const update = { ...draft, previousUsername: draft.username, bio: "", revision: 1 }
    const concurrent = await Promise.all([edit(write(update)), edit(write(update))])
    assert.deepEqual(concurrent.map(r => r.status).sort(), [200, 409])
    const updated = await (await header(request())).json()
    assert.equal(updated.image, saved.image)
    assert.equal(updated.bio, "")
    assert.equal((await edit(write({ ...update, revision: 2, avatar: null }))).status, 200)
    assert.equal((await (await header(request())).json()).image, null)
    const activityId = row.activityId
    assert.equal((await rate(write({ activityId, rating: 11 }))).status, 400)
    assert.equal((await rate(write({ activityId, rating: 7, userId: user.id }))).status, 400)
    assert.equal((await rate(write({ activityId: randomUUID(), rating: 7 }))).status, 404)
    assert.equal((await rate(write({ activityId, rating: 7 }))).status, 200)
    assert.equal((await (await rating(request(`?activityId=${activityId}`))).json()).rating, 7)
    const monday = new Date(`${stats.firstMonday}T00:00Z`)
    monday.setUTCDate(monday.getUTCDate() + 77)
    const selected = { timeZone: "Asia/Kolkata", week: monday.toISOString().slice(0, 10), metric: "count", target: 4, sport: "all" }
    assert.equal((await goal(write({ ...selected, week: "2020-01-06" }))).status, 409)
    assert.equal((await goal(write({ ...selected, target: -1 }))).status, 400)
    assert.equal((await goal(write(selected))).status, 200)
    const refreshed = await (await progress(request("?timeZone=Asia%2FKolkata"))).json()
    assert.equal(refreshed.goals[0].target, 4)
    assert.equal(refreshed.groups[0].effortSeconds, 7 * 1900)
  } finally {
    await db.$client.query('DELETE FROM "user" WHERE email = $1', [email])
  }
})
