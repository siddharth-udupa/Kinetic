import assert from "node:assert/strict"
import { randomUUID } from "node:crypto"
import { createRequire } from "node:module"
import test from "node:test"
import { profileFixtures } from "./profile-fixtures.mjs"

const require = createRequire(import.meta.url)

test("sharing is explicit, revocable and independent of every private workout and login detail", async t => {
  const { pool, athlete, ids, CreateActivity } = await profileFixtures(t)
  const { GET: header, PUT: edit } = require("../app/api/profile/route.ts")
  const { GET: lookup } = require("../app/api/profile/athlete/route.ts")
  const { PUT: sharing } = require("../app/api/profile/sharing/route.ts")
  const { GET: list, PUT: change } = require("../app/api/profile/follows/route.ts")
  const { GET: progress } = require("../app/api/profile/progress/route.ts")
  const { GET: records } = require("../app/api/profile/records/route.ts")
  const a = await athlete("Runner")
  const b = await athlete("Cyclist")
  const username = `test_${randomUUID().slice(0, 8)}`
  await pool.query('UPDATE "user" SET username = $2, image = $3 WHERE id = $1',
    [a.id, username, "https://example.invalid/private-sign-in-image"])
  for (const handler of [lookup, list, sharing, change]) {
    await a.call(handler, "", 401, {})
    await a.call(handler, "", 403, { cookie: a.cookie, "x-page-account": b.id })
  }
  const preview = { enabled: true, revision: 0, name: a.name, username }
  const byName = `?username=${username.toUpperCase()}`
  assert.equal((await a.call(header)).shareId, null)
  await b.call(lookup, byName, 404)
  await b.call(lookup, `?userId=${a.id}`, 400)
  await a.call(sharing, { ...preview, userId: b.id }, 400)
  await a.call(sharing, { ...preview, name: b.name }, 409)
  await a.call(sharing, { ...preview, username: null }, 409)
  await a.call(edit, { name: a.name, revision: 0, bio: "Trails", username, previousUsername: username })
  await a.call(sharing, preview, 409)
  const { shareId: id } = await a.call(sharing, { ...preview, revision: 1 })
  const link = `?id=${id}`
  const shared = { id, name: a.name, username, image: null, bio: "Trails", isSelf: false, following: false, followsYou: false }
  assert.deepEqual(await b.call(lookup, link), shared)
  assert.deepEqual(await b.call(lookup, byName), shared)
  assert.equal((await a.call(lookup, link)).isSelf, true)
  await b.call(lookup, `${link}&username=${username}`, 400)
  const workout = await CreateActivity({
    userId: a.id, title: "Only run this week", type: "run", distance: 5000, duration: 1600,
    elevationGain: 22, elevationLoss: 10, startTime: new Date(Date.now() - 1000),
  })
  assert.equal((await a.call(header)).activityCount, 1)
  assert.deepEqual(await b.call(lookup, link), shared)
  assert.deepEqual((await b.call(progress)).groups, [])
  assert.deepEqual(await b.call(records, `?activityId=${workout.activityId}`), [])
  await b.call(progress, `?userId=${a.id}`, 400)
  await a.call(change, { action: "follow", id }, 422)
  await b.call(change, { action: "follow", id }, 409)
  await b.call(change, { action: "follow", id, userId: a.id }, 400)
  const { shareId: other } = await b.call(sharing, { enabled: true, revision: 0, name: b.name, username: null })
  await Promise.all([b.call(change, { action: "follow", id }), b.call(change, { action: "follow", id }),
    a.call(change, { action: "follow", id: other })])
  assert.deepEqual(await b.call(lookup, link), { ...shared, following: true, followsYou: true })
  const followers = "?list=followers"
  const following = "?list=following"
  await b.call(list, `${followers}&userId=${a.id}`, 400)
  assert.deepEqual(await b.call(list, following), {
    items: [{ id, name: a.name, username, image: null }], total: 1, next: null,
  })
  assert.equal((await a.call(header)).followers, 1)
  assert.equal((await a.call(header)).following, 1)
  await a.call(sharing, { enabled: false, shareId: other }, 409)
  await a.call(sharing, { enabled: false, shareId: id })
  await b.call(lookup, link, 404)
  await b.call(lookup, byName, 404)
  await b.call(change, { action: "follow", id }, 404)
  assert.equal((await b.call(header)).followers, 0)
  assert.equal((await b.call(header)).following, 0)
  assert.deepEqual(await b.call(list, following), { items: [], total: 0, next: null })
  assert.deepEqual(await b.call(list, followers), { items: [], total: 0, next: null })
  const { shareId: fresh } = await a.call(sharing, { ...preview, revision: 3 })
  assert.notEqual(fresh, id)
  await b.call(lookup, link, 404)
  await a.call(sharing, { enabled: false, shareId: id }, 409)
  assert.equal((await b.call(list, followers)).items[0].id, fresh)
  await b.call(change, { action: "remove", id: fresh })
  assert.equal((await b.call(list, followers)).total, 0)
  assert.equal((await b.call(list, following)).total, 1)
  await b.call(change, { action: "unfollow", id: fresh })
  assert.equal((await a.call(header)).followers, 0)

  const people = Array.from({ length: 14 }, () => randomUUID())
  ids.push(...people)
  await pool.query(`INSERT INTO "user" (id, name, email, email_verified, created_at, updated_at)
    SELECT id, 'Athlete', id || '@example.invalid', false, now(), now() FROM unnest($1::text[]) ids(id)`, [people])
  await pool.query(`INSERT INTO athlete_profiles (user_id, name, share_id)
    SELECT id, 'Athlete', gen_random_uuid() FROM unnest($1::text[]) ids(id)`, [people])
  await pool.query(`INSERT INTO athlete_follows (follower_id, target_id)
    SELECT id, $2 FROM unnest($1::text[]) ids(id)`, [people, a.id])
  const first = await a.call(list, followers)
  assert.equal(first.total, 14)
  assert.equal(first.items.length, 12)
  const second = await a.call(list, `${followers}&cursor=${first.next}`)
  assert.equal(second.next, null)
  assert.equal(new Set([...first.items, ...second.items].map(row => row.id)).size, 14)
  assert.equal((await a.call(header)).followers, 14)
})
