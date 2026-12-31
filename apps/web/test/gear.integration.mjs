// Opt in via run_testdb from apps/web.
import assert from "node:assert/strict"
import { randomUUID } from "node:crypto"
import { createRequire } from "node:module"
import test from "node:test"
import { profileFixtures } from "./profile-fixtures.mjs"

const require = createRequire(import.meta.url)

test("gear is private, counts each workout once and keeps history through retirement", async t => {
  const { athlete, CreateActivity, pool } = await profileFixtures(t)
  const { assignGear, DeleteActivity, getActivityDetails } = require("@repo/db")
  const { GET, POST, PUT, DELETE } = require("../app/api/profile/gear/route.ts")
  const { GET: detail } = require("../app/api/profile/gear/item/route.ts")
  const { GET: read, PUT: assign } = require("../app/api/profile/gear/activity/route.ts")
  const { GET: history } = require("../app/api/profile/activities/route.ts")
  const { GET: stats } = require("../app/api/profile/statistics/route.ts")
  const a = await athlete("Runner")
  const b = await athlete("Rider")
  const post = (input, status = 200, owner = a) => owner.call(POST, input, status, undefined, "POST")
  const remove = (id, revision, status = 200, owner = a) =>
    owner.call(DELETE, { id, revision }, status, undefined, "DELETE")
  const item = (id, status = 200, owner = a) => owner.call(detail, `?id=${id}`, status)
  const links = id => a.call(history, `?gearId=${id}`)
  const link = (activityId, gearId, previousId = null, status = 200, owner = a) =>
    owner.call(assign, { activityId, gearId, previousId }, status)
  const workout = async (owner, distance, day) => (await CreateActivity({
    userId: owner.id, type: "run", title: "Run", distance, duration: 1300, elevationGain: 6, elevationLoss: 4,
    startTime: new Date(day),
  })).activityId
  const first = await workout(a, 3490, "2025-10-01")
  const latest = await workout(a, 6370, "2025-11-02")
  const foreign = await workout(b, 60000, "2025-10-01")
  const future = await workout(a, 50000, Date.now() + 86400000)
  const shoes = { id: randomUUID(), name: "  Trail shoes 🍏  ", kind: "shoes" }
  const bike = { id: randomUUID(), name: "Road bike", kind: "bike" }
  const theirs = { id: randomUUID(), name: "Other bike", kind: "bike" }
  assert.equal((await a.call(stats)).gear, null)
  assert.equal((await getActivityDetails(first, a.id)).gear, null)
  assert.equal((await links("none")).total, 2)
  await a.call(GET, "", 401, {})
  await a.call(GET, "", 403, { cookie: a.cookie, "x-page-account": b.id })
  for (const filter of ["?retired=active", "?cursor=invalid", `?userId=${b.id}`]) await a.call(GET, filter, 400)
  for (const patch of [{ kind: "car" }, { userId: b.id }, { name: " " }, { name: "a\nb" }, { name: "a".repeat(61) },
    { id: "fake" }, { distance: 100 }, { retired: true }, { assignment: { activityId: first } }]) {
    await post({ ...shoes, ...patch }, 400)
  }
  await post({ ...shoes, assignment: { activityId: foreign, previousId: null } }, 404)
  await post({ ...shoes, assignment: { activityId: future, previousId: null } }, 404)
  assert.equal((await a.call(GET)).total, 0)
  const create = { ...shoes, assignment: { activityId: first, previousId: null } }
  await Promise.all([post(create), post(create)])
  await post({ ...create, name: "Overwrite" }, 409)
  await post(bike)
  await post(theirs, 200, b)
  await post(shoes, 404, b)
  await item(shoes.id, 404, b)
  await b.call(read, `?activityId=${first}`, 404)
  await b.call(PUT, { ...shoes, retired: true, revision: 1 }, 409)
  await remove(shoes.id, 1, 409, b)
  await link(first, theirs.id, shoes.id, 404)
  await link(foreign, shoes.id, null, 404)
  await link(future, shoes.id, null, 404)
  assert.equal((await links(theirs.id)).total, 0)
  assert.deepEqual((await a.call(GET)).items.map(row => row.id), [bike.id, shoes.id])
  assert.equal((await a.call(stats)).gear.name, "Trail shoes 🍏")
  const label = { ...shoes, name: shoes.name.trim(), retired: false, revision: 1 }
  assert.deepEqual((await getActivityDetails(first, a.id)).gear, label)
  assert.deepEqual((await a.call(read, `?activityId=${first}`)).gear, label)
  const competing = await Promise.all([shoes.id, bike.id].map(gearId =>
    assignGear(a.id, { activityId: latest, previousId: null, gearId })))
  assert.equal(competing.filter(value => value === "stale").length, 1)
  const selected = (await getActivityDetails(latest, a.id)).gear
  assert.deepEqual(competing.find(value => value !== "stale"), { gearId: selected.id })
  await link(latest, null, selected.id)
  await Promise.all([link(latest, shoes.id), link(latest, shoes.id)])
  assert.deepEqual(await item(shoes.id), { ...label, count: 2, distance: 9860 })
  assert.equal((await links(shoes.id)).total, 2)
  assert.equal((await links("none")).total, 0)
  assert.equal((await a.call(stats)).gear.distance, 9860)
  await link(latest, bike.id, null, 409)
  await post({ ...bike, id: randomUUID(), assignment: { activityId: latest, previousId: null } }, 409)
  assert.equal((await a.call(GET)).total, 2)
  await link(latest, bike.id, shoes.id)
  assert.equal((await item(shoes.id)).distance, 3490)
  assert.equal((await a.call(stats)).gear.name, bike.name)
  assert.equal((await item(bike.id)).distance, 6370)
  await a.call(PUT, { ...label, name: "Green trail", retired: true })
  await a.call(PUT, label, 409)
  await remove(shoes.id, 1, 409)
  assert.equal((await a.call(GET)).total, 1)
  assert.equal((await a.call(GET, "?retired=1")).items[0].distance, 3490)
  assert.equal((await getActivityDetails(first, a.id)).gear.retired, true)
  await link(latest, shoes.id, bike.id, 409)
  await link(first, null, shoes.id)
  assert.equal((await item(shoes.id)).distance, 0)
  await a.call(PUT, { ...label, revision: 2 })
  await link(first, shoes.id)
  await DeleteActivity(latest, a.id)
  assert.equal((await item(bike.id)).count, 0)
  assert.equal((await a.call(stats)).gear.name, label.name)
  await remove(shoes.id, 3)
  assert.equal((await getActivityDetails(first, a.id)).gear, null)
  assert.equal((await links("none")).total, 1)
  assert.equal((await b.call(GET)).total, 1)
  await pool.query(`INSERT INTO athlete_gear (gear_id, user_id, name, kind, created)
    SELECT gen_random_uuid(), $1, 'Kit ' || i, 'other', '2025-02-03T04:05:06.999999Z'
    FROM generate_series(1, 14) AS i`, [a.id])
  const page = await a.call(GET)
  const tail = await a.call(GET, `?cursor=${encodeURIComponent(page.next)}`)
  assert.equal(page.total, 15)
  assert.equal(tail.next, null)
  assert.equal(new Set([...page.items, ...tail.items].map(row => row.id)).size, 15)
})
