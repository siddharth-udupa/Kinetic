import assert from "node:assert/strict"
import { randomUUID } from "node:crypto"
import { createRequire } from "node:module"
import test from "node:test"
import sharp from "sharp"
import { profileFixtures } from "./profile-fixtures.mjs"

const require = createRequire(import.meta.url)
const source = async red => (await sharp({ create: {
  width: 640, height: 480, channels: 3, background: { r: red, g: 90, b: 60 },
} }).withMetadata({ exif: { IFD0: { Artist: "Private metadata" } } }).png().toBuffer()).toString("base64")

test("photo pages, full-size reads and removal stay scoped to the owner and source workout", async t => {
  const { pool, athlete, CreateActivity } = await profileFixtures(t)
  const { DeleteActivity } = require("@repo/db")
  const { GET: gallery, POST: upload, DELETE: remove } = require("../app/api/profile/photos/route.ts")
  const { GET: detail } = require("../app/api/profile/photo/route.ts")
  const { PUT: share } = require("../app/api/profile/sharing/route.ts")
  const { GET: lookup } = require("../app/api/profile/athlete/route.ts")
  const a = await athlete("Photographer")
  const b = await athlete("Other athlete")
  const post = (owner, input, status) => owner.call(upload, input, status, undefined, "POST")
  const drop = (owner, input, status) => owner.call(remove, input, status, undefined, "DELETE")
  for (const handler of [gallery, detail, upload, remove]) {
    await a.call(handler, "", 401, {})
    await a.call(handler, "", 403, { cookie: a.cookie, "x-page-account": b.id })
  }
  const workout = {
    userId: a.id, title: "Morning walk", type: "walk", distance: 2000, duration: 1800,
    elevationGain: 12, elevationLoss: 15, startTime: new Date(Date.now() - 3600000),
  }
  const { activityId } = await CreateActivity(workout)
  const older = await CreateActivity({ ...workout, title: "Older walk", startTime: new Date(Date.now() - 7200000) })
  const later = await CreateActivity({ ...workout, startTime: new Date(Date.now() + 7200000) })
  const { shareId } = await a.call(share, { enabled: true, revision: 0, name: a.name, username: null })
  const card = await b.call(lookup, `?id=${shareId}`)
  const photo = await source(0)
  const input = { activityId, photo }
  await post(a, { ...input, userId: a.id }, 400)
  await post(a, { ...input, activityId: randomUUID() }, 404)
  await post(a, { ...input, activityId: later.activityId }, 404)
  await post(b, input, 404)
  await post(a, { activityId, photo: "not a photo" }, 422)
  const concurrent = await Promise.all([post(a, input), post(a, input)])
  assert.deepEqual(concurrent.map(row => row.added).sort(), [false, true])
  const page = await a.call(gallery)
  assert.equal(page.total, 1)
  const [item] = page.items
  assert.deepEqual(Object.keys(item).sort(), ["activityId", "id", "thumbnail", "title"])
  assert.equal(item.activityId, activityId)
  const key = { activityId, id: item.id }
  const query = `?activityId=${activityId}&id=${item.id}`
  const full = await a.call(detail, query)
  for (const [uri, width, height] of [[item.thumbnail, 288, 384], [full.image, 640, 480]]) {
    assert.match(uri, /^data:image\/jpeg;base64,/)
    const metadata = await sharp(Buffer.from(uri.split(",")[1], "base64")).metadata()
    assert.deepEqual([metadata.width, metadata.height], [width, height])
    assert.equal(metadata.exif, undefined)
  }
  assert.deepEqual(await b.call(lookup, `?id=${shareId}`), card)
  assert.deepEqual(await b.call(gallery, `?activityId=${activityId}`), { items: [], total: 0, next: null })
  await b.call(gallery, `?userId=${a.id}`, 400)
  await b.call(detail, query, 404)
  await drop(b, key, 404)
  await a.call(detail, `?activityId=${older.activityId}&id=${item.id}`, 404)
  await drop(a, { ...key, activityId: older.activityId }, 404)
  await a.call(gallery, "?cursor=bad", 400)
  for (let i = 1; i <= 12; i++) assert.equal((await post(a, { activityId, photo: await source(i * 19) })).added, true)
  assert.equal((await post(a, { ...input, activityId: older.activityId })).added, true)
  // Exercise both microsecond and UUID tie-breaks at a page boundary.
  await pool.query(`UPDATE activity_photos SET uploaded = '2026-01-01 01:02:03.456789+00'
    WHERE activity_id = $1`, [activityId])
  const first = await a.call(gallery)
  assert.equal(first.total, 14)
  assert.equal(first.items.length, 12)
  assert.match(first.next, /\.456789Z_/)
  const second = await a.call(gallery, `?cursor=${first.next}`)
  assert.equal(second.next, null)
  assert.equal(second.items[1].activityId, older.activityId)
  assert.equal(new Set([...first.items, ...second.items].map(row => row.id)).size, 14)
  assert.equal((await a.call(gallery, `?activityId=${activityId}`)).total, 13)
  await drop(a, key)
  await a.call(detail, query, 404)
  assert.equal((await a.call(gallery)).total, 13)
  await DeleteActivity(activityId, a.id)
  assert.equal((await pool.query("SELECT count(*)::int FROM activity_photos WHERE activity_id = $1", [activityId])).rows[0].count, 0)
  assert.equal((await a.call(gallery)).total, 1)
  const remaining = second.items[1]
  await DeleteActivity(older.activityId, a.id)
  await a.call(detail, `?activityId=${older.activityId}&id=${remaining.id}`, 404)
  assert.deepEqual(await a.call(gallery), { items: [], total: 0, next: null })
})
