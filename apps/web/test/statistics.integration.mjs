import assert from "node:assert/strict"
import { createRequire } from "node:module"
import test from "node:test"
import { profileFixtures } from "./profile-fixtures.mjs"

const require = createRequire(import.meta.url)

test("statistics reconcile to private monthly history through local year boundaries, gaps and deletions", async t => {
  const { pool, athlete, CreateActivity } = await profileFixtures(t)
  const { DeleteActivity, getProfileStatistics } = require("@repo/db")
  const { GET: statistics } = require("../app/api/profile/statistics/route.ts")
  const { GET: history } = require("../app/api/profile/activities/route.ts")
  const a = await athlete("Runner")
  const b = await athlete("Other athlete")
  await a.call(statistics, "", 401, {})
  await a.call(statistics, "", 403, { cookie: a.cookie, "x-page-account": b.id })
  for (const query of ["?year=202", "?year=0000", "?timeZone=bad", `?userId=${b.id}`]) {
    await a.call(statistics, query, 400)
  }
  for (const query of ["?month=2024-13", "?month=2024-02&day=2024-02-19", "?month=0000-01"]) {
    await a.call(history, query, 400)
  }
  const empty = await a.call(statistics)
  assert.deepEqual(empty, {
    year: empty.currentMonth.slice(0, 4), currentMonth: empty.currentMonth, previousYear: null,
    nextYear: null, months: [], lifetime: [], routes: 0, segments: 0, gear: null,
  })
  const timeZone = "Asia/Kolkata"
  const base = {
    userId: a.id, title: "New Year", type: "run", distance: 3100, duration: 1250,
    elevationGain: 7, elevationLoss: 4, startTime: new Date("2023-12-31T18:30:00Z"),
  }
  await CreateActivity({ ...base, userId: b.id, distance: 99887 })
  await CreateActivity({ ...base, startTime: new Date("2018-05-12T03:00:00Z") })
  const january = await CreateActivity(base)
  await CreateActivity({ ...base, distance: 900, duration: 0, elevationGain: -1 })
  await CreateActivity({ ...base, type: "ride", startTime: new Date("2024-02-29T18:29:59Z") })
  await CreateActivity({ ...base, type: "walk", startTime: new Date("2024-02-29T18:30:00Z") })
  await CreateActivity({ ...base, startTime: new Date(Date.now() + 86_400_000) })
  await pool.query(`INSERT INTO planned_routes (id, user_id, name, distance, duration, snapshot)
    SELECT gen_random_uuid(), $1, 'Loop', 1000, 360, '{}' FROM generate_series(1, 23)`, [a.id])
  const year = await a.call(statistics, `?timeZone=${timeZone}&year=2024`)
  assert.equal(year.routes, 23)
  assert.equal(year.previousYear, "2018")
  assert.equal(year.nextYear, year.currentMonth.slice(0, 4))
  const totals = { count: 1, timed: 1, distance: 3100, duration: 1250, gain: 7 }
  assert.deepEqual(year.months, [
    { month: "2024-01", type: "run", ...totals, count: 2, distance: 4000 },
    { month: "2024-02", type: "ride", ...totals },
    { month: "2024-03", type: "walk", ...totals },
  ])
  assert.deepEqual(year.lifetime.find(row => row.type === "run"), {
    type: "run", count: 3, timed: 2, distance: 7100, duration: 2500, gain: 14,
  })
  assert.equal((await a.call(statistics, "?year=2018")).nextYear, "2023")
  assert.equal((await a.call(statistics, "?year=9999")).year, empty.year)
  for (const group of year.months) {
    const list = await a.call(history, `?timeZone=${timeZone}&month=${group.month}&sport=${group.type}`)
    assert.equal(list.total, group.count)
    for (const field of ["distance", "gain", "duration"]) {
      assert.equal(list.items.reduce((sum, row) => sum + row[field], 0), group[field])
    }
  }
  const other = await b.call(statistics)
  assert.equal(other.routes, 0)
  assert.equal(other.lifetime[0].count, 1)
  assert.equal(other.lifetime[0].distance, 99887)
  const atMidnight = await getProfileStatistics(a.id, { timeZone }, base.startTime)
  assert.equal(atMidnight.currentMonth, "2024-01")
  assert.equal(atMidnight.months.length, 1)
  assert.equal(atMidnight.months[0].count, 2)
  assert.equal(atMidnight.nextYear, null)
  await DeleteActivity(january.activityId, a.id)
  const after = await a.call(statistics, `?timeZone=${timeZone}&year=2024`)
  assert.equal(after.months[0].timed, 0)
  assert.equal(after.months[0].distance, 900)
  // Old imports can lack a start. Keep the same local upload month
  // through a cursor boundary with identical timestamps.
  await pool.query(`INSERT INTO activities
    (user_id, type, title, distance, duration, elevation_gain, elevation_loss, created_at)
    SELECT $1, 'hike', 'Old trail', 500, 60, 10, 0,
      '2024-03-31 18:30:00.000001+00'::timestamptz::timestamp
    FROM generate_series(1, 13)`, [a.id])
  const april = (await a.call(statistics, `?timeZone=${timeZone}&year=2024`)).months.at(-1)
  assert.deepEqual(april, { month: "2024-04", type: "hike", distance: 6500, count: 13, duration: 780, gain: 130, timed: 13 })
  const filter = `?timeZone=${timeZone}&month=2024-04&sport=hike&q=trail`
  const first = await a.call(history, filter)
  const next = await a.call(history, `${filter}&cursor=${encodeURIComponent(first.next)}`)
  assert.equal(first.total, 13)
  assert.equal(next.next, null)
  assert.equal(next.items.length, 1)
  const rows = [...first.items, ...next.items]
  assert.equal(new Set(rows.map(row => row.id)).size, 13)
  assert.ok(rows.every(row => row.uploadDate))
})
