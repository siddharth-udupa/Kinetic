// Run through run_testdb. An optional timed GPX file adds a real-world round trip.
import assert from "node:assert/strict"
import { randomUUID } from "node:crypto"
import { readFileSync } from "node:fs"
import { createRequire } from "node:module"
import test from "node:test"
import { profileFixtures } from "./profile-fixtures.mjs"

const require = createRequire(import.meta.url)
const { normalizeMobileActivity, normalizeGpxActivity } = require("../lib/normalization/index.ts")
const { matchSegment } = require("@repo/gpx")

function track(seconds, type = "run", offset = 0) {
  const startedAt = Date.parse("2025-12-31T20:00:00Z")
  const points = Array.from({ length: 121 }, (_, i) => ({
    latitude: 12 + 10 * i * 180 / (Math.PI * 6371000), longitude: 75 + offset,
    timestamp: startedAt + i * seconds * 1000,
  }))
  return normalizeMobileActivity({
    points, type, startedAt, title: "Town circuit", distanceMeters: 1200, durationSeconds: seconds * 120,
  })
}

test("private segments match both directions of save order, rank, paginate and cascade", async t => {
  const { pool, athlete, CreateActivity } = await profileFixtures(t)
  const { DeleteActivity, getActivityDetails } = require("@repo/db")
  const { GET: list, POST, DELETE } = require("../app/api/profile/segments/route.ts")
  const { GET: preview } = require("../app/api/profile/segments/track/route.ts")
  const { GET: attempts } = require("../app/api/profile/segments/attempts/route.ts")
  const { GET: stats } = require("../app/api/profile/statistics/route.ts")
  const { GET: history } = require("../app/api/profile/activities/route.ts")
  const a = await athlete("First athlete")
  const b = await athlete("Second athlete")
  const save = async (owner, { streams, efforts, sections, ...row }, activityId = randomUUID(), matcher = matchSegment) =>
    (await CreateActivity({ ...row, userId: owner.id, activityId }, streams, efforts, { sections, matchSegment: matcher })).activityId
  const post = (input, status = 200, owner = a) => owner.call(POST, input, status, undefined, "POST")
  const remove = (id, status = 200, owner = a) => owner.call(DELETE, { id }, status, undefined, "DELETE")

  await a.call(list, "", 401, {})
  await a.call(list, "", 403, { cookie: a.cookie, "x-page-account": b.id })
  await a.call(list, `?userId=${b.id}`, 400)
  await a.call(list, "?cursor=bad", 400)
  await a.call(history, "?segmentReady=0", 400)
  const older = await save(a, track(4))
  const activityId = await save(a, track(3))
  const ride = await save(a, track(2, "ride"))
  const distant = await save(a, track(2, "run", 1))
  const other = await save(b, track(2))
  const untimed = await save(a, { ...track(3), sections: [] })
  const future = await save(a, { ...track(2), startTime: new Date(Date.now() + 86400000) })
  const detail = await getActivityDetails(activityId, a.id)
  assert.equal(detail.hasSegmentTrack, true)
  assert.ok(!("sections" in detail))
  assert.equal((await getActivityDetails(untimed, a.id)).hasSegmentTrack, false)
  assert.equal((await getActivityDetails(future, a.id)).hasSegmentTrack, false)
  assert.equal((await a.call(history, "?segmentReady=1")).total, 4)
  const query = `?activityId=${activityId}`
  const outline = await a.call(preview, query)
  assert.deepEqual(outline.trace[0], [0, 0])
  assert.equal(outline.distances.at(-1), 1200)
  assert.equal(outline.total, 1)
  assert.deepEqual(Object.keys(outline).sort(), ["distances", "part", "title", "total", "trace"])
  await a.call(preview, `${query}&part=1`, 404)
  await a.call(preview, `${query}&part=-1`, 400)
  await b.call(preview, query, 404)
  const input = { activityId, name: "  Riverside  ", startDistance: 100, endDistance: 1100 }
  for (const patch of [{ userId: b.id }, { name: " " }, { endDistance: 299 },
    { startDistance: -1 }, { duration: 1 }, { startDistance: 100.5 }, { endDistance: 10101 }]) {
    await post({ ...input, ...patch }, 400)
  }
  for (const id of [future, untimed, other]) await post({ ...input, activityId: id }, 404)
  await post(input, 404, b)
  await post({ ...input, endDistance: 1450 }, 422)
  const concurrent = randomUUID()
  const [{ id }, retry] = await Promise.all([
    post(input), post(input), save(a, track(5), concurrent), save(a, track(5), concurrent),
  ])
  assert.equal(retry.id, id)
  await post({ ...input, name: "Duplicate" }, 422)
  const first = await a.call(list)
  assert.equal(first.total, 1)
  assert.equal(first.items[0].name, "Riverside")
  assert.equal(first.items[0].count, 3)
  assert.equal(first.items[0].best, 300)
  assert.equal(first.items[0].attempt, null)
  assert.equal(first.items[0].sourceId, activityId)
  assert.equal(first.items[0].path, undefined)
  assert.equal((await a.call(stats)).segments, 1)
  assert.equal((await b.call(stats)).segments, 0)
  assert.equal((await b.call(list)).total, 0)
  for (const id of [other, future, ride, distant, untimed]) {
    assert.equal((await a.call(list, `?activityId=${id}`)).total, 0)
  }
  const ranks = `?id=${id}&timeZone=Asia%2FKolkata`
  await b.call(attempts, ranks, 404)
  await remove(id, 404, b)
  await a.call(attempts, `${ranks}&cursor=bogus`, 400)
  const fastest = await save(a, track(2))
  assert.deepEqual((await a.call(list, query)).items[0].attempt, {
    startDistance: 100, endDistance: 1100, duration: 300, rank: 2,
  })
  const timeline = await a.call(attempts, ranks)
  assert.deepEqual(timeline.items.map(row => row.id), [fastest, activityId, older, concurrent])
  assert.equal(timeline.items[0].date, "2026-01-01")
  await DeleteActivity(fastest, a.id)
  assert.equal((await a.call(list, query)).items[0].attempt.rank, 1)

  const failed = randomUUID()
  await assert.rejects(save(a, track(2), failed, () => { throw Error("Matching failed") }), /Matching failed/)
  assert.equal(await getActivityDetails(failed, a.id), undefined)
  for (let i = 0; i < 11; i++) await save(a, track(4))
  const page1 = await a.call(attempts, ranks)
  const page2 = await a.call(attempts, `${ranks}&cursor=${encodeURIComponent(page1.next)}`)
  assert.equal(page1.total, 14)
  assert.equal(page2.next, null)
  const rows = [...page1.items, ...page2.items]
  assert.equal(new Set(rows.map(row => row.id)).size, 14)
  assert.deepEqual(rows.map(row => row.rank), [1, ...Array(12).fill(2), 14])
  for (let i = 0; i < 12; i++) await post({ ...input, startDistance: 200 + i, name: `Bend ${i}` })
  const library = await a.call(list)
  assert.equal(library.total, 13)
  assert.equal(library.items[0].count, 14)
  const tail = await a.call(list, `?cursor=${encodeURIComponent(library.next)}`)
  assert.deepEqual(tail.items.map(row => row.id), [id])
  await remove(id)
  await a.call(attempts, ranks, 404)
  assert.equal((await a.call(stats)).segments, 12)
  assert.ok(await getActivityDetails(activityId, a.id))
  await DeleteActivity(activityId, a.id)
  assert.equal((await a.call(list)).total, 0)
  assert.equal((await a.call(stats)).segments, 0)
  assert.equal((await pool.query("SELECT 1 FROM segment_attempts WHERE activity_id = $1", [older])).rowCount, 0)
  assert.ok(await getActivityDetails(older, a.id))

  if (process.argv[2]) {
    const data = normalizeGpxActivity({ title: "Timed GPX", xmlContent: readFileSync(process.argv[2], "utf8") })
    const source = await save(b, data)
    const second = await save(b, data)
    const { id: realId } = await post({ ...input, activityId: source }, 200, b)
    const real = await b.call(attempts, `?id=${realId}`)
    assert.equal(real.total, 2)
    assert.ok(real.items.some(row => row.id === second))
    assert.equal(real.items[0].duration, real.items[1].duration)
    assert.ok((await b.call(preview, `?activityId=${source}`)).trace.length <= 502)
    t.diagnostic(`Matched a 1000 m segment on both imports in ${real.items[0].duration} s`)
  }
})
