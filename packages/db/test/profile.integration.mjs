// Opt in only. Run through the validated run_testdb helper from the repository instructions.
import assert from "node:assert/strict"
import { randomUUID } from "node:crypto"
import { createRequire } from "node:module"
import test from "node:test"
import { HistoryQuery } from "../../validation/src/profile.ts"
import { progressCalendar } from "../../../apps/mobile/src/lib/progress.ts"

const require = createRequire(import.meta.url)
const {
  db, getProfileHeader, getProgress, getProfileActivities, getWeeklyStreak, CreateActivity, DeleteActivity,
  getRating, saveGoal, saveRating,
} = require("../src/index.ts")

test("profile queries use local calendar dates and reconcile with the owner's history", async t => {
  const url = new URL(process.env.DATABASE_URL)
  assert.ok(["postgres:", "postgresql:"].includes(url.protocol) && url.hostname === "127.0.0.1"
    && (url.port || "5432") === "5432" && url.pathname === "/testdb" && url.username === "agent_test"
    && !url.search && !url.hash, "Use run_testdb")
  const pool = db.$client
  t.after(() => pool.end())
  const identity = await pool.query("SELECT current_database(), current_user")
  assert.deepEqual(identity.rows, [{ current_database: "testdb", current_user: "agent_test" }])

  const owner = randomUUID()
  const other = randomUUID()
  await pool.query(`
    INSERT INTO "user" (id, name, email, email_verified, created_at, updated_at)
    SELECT id, 'Profile test', id || '@example.invalid', false, now(), now()
    FROM unnest($1::text[]) AS ids(id)
  `, [[owner, other]])
  try {
    const now = new Date("2026-12-21T08:00:00Z")
    const timeZone = "Asia/Kolkata"
    const read = () => getProgress(owner, timeZone, now)
    const history = filter => getProfileActivities(owner, { timeZone, ...filter }, now)
    const save = (title, start, distance, duration, elevationGain, type = "run", userId = owner) =>
      CreateActivity({ userId, type, title, startTime: new Date(start), distance, duration, elevationGain, elevationLoss: 0 })

    assert.deepEqual((await read()).groups, [])
    assert.equal((await getProfileHeader(owner, now)).activityCount, 0)
    await save("Evening run", "2026-10-08T14:00:00Z", 3460, 1740, 3)
    const park = await save("Park 50%_run", "2026-10-10T01:00:00Z", 6400, 2880, 5)
    await save("Afternoon ride", "2026-10-10T09:00:00Z", 15000, 2700, 70, "ride")
    await save("Private", "2026-10-10T01:00:00Z", 42000, 20, 7, "run", other)
    await save("Before window", "2026-10-04T18:29:59Z", 80, 40, 0)
    await save("Future", "2026-12-21T08:00:01Z", 90, 45, 0)
    await save("Sunday", "2026-12-20T18:29:59Z", 100, 45, 2)
    const data = await read()
    assert.equal(data.firstMonday, "2026-10-05")
    assert.equal(data.today, "2026-12-21")
    const run = progressCalendar(data, "run")[0]
    assert.deepEqual([run.count, run.distance, run.duration, run.gain], [2, 9860, 4620, 8])
    assert.equal(progressCalendar(data, "all")[0].days[5].distance, 21400)
    const week = await history({ week: data.firstMonday, sport: "run" })
    assert.equal(week.total, run.count)
    assert.equal(week.items.reduce((sum, row) => sum + row.distance, 0), run.distance)
    assert.equal((await history({ day: "2026-10-10" })).total, 2)
    assert.equal((await history({ q: "PARK 50%_" })).items[0].id, park.activityId)
    assert.equal((await history({ q: "%" })).total, 1)
    assert.equal((await getProfileHeader(owner, now)).activityCount, 5)
    assert.equal((await getWeeklyStreak(owner, timeZone, now)).weeks, 1)
    const goal = { timeZone, sport: "run", metric: "distance", target: 9000, week: "2026-10-05" }
    const october = new Date("2026-10-10T16:00:00Z")
    assert.equal(await saveGoal(owner, goal, now), null)
    await saveGoal(owner, goal, october)
    await saveGoal(owner, { ...goal, week: "2026-10-12", target: 10000 }, october)
    await saveGoal(other, { ...goal, target: 12 }, october)
    const atGoal = async () => getProgress(owner, timeZone, october)
    assert.deepEqual((await atGoal()).goals.map(g => g.target), [10000, 9000])
    assert.deepEqual((await read()).goals.map(g => g.target), [10000])
    const reached = async () => progressCalendar(await atGoal(), "run")[11].distance >= goal.target
    assert.equal(await reached(), true)
    assert.equal(await getRating(other, park.activityId), null)
    assert.equal(await saveRating(other, park.activityId, 10), null)
    assert.deepEqual(await getRating(owner, park.activityId), { rating: null })
    await saveRating(owner, park.activityId, 7)
    await saveRating(owner, park.activityId, 8)
    const effort = async () => progressCalendar(await atGoal(), "run")[11]
    assert.equal((await effort()).rated, 1)
    assert.equal((await effort()).effortSeconds, 8 * 2880)
    await saveRating(owner, park.activityId, null)
    assert.equal((await effort()).rated, 0)
    await saveRating(owner, park.activityId, 4)
    assert.equal(await DeleteActivity(park.activityId, other), null)
    await DeleteActivity(park.activityId, owner)
    assert.equal((await effort()).rated, 0)
    assert.equal(await reached(), false)
    await saveGoal(owner, { ...goal, week: "2026-12-21", target: 0 }, now)
    assert.equal((await read()).goals[0].target, 0)
    assert.equal((await atGoal()).goals.at(-1).target, 9000)
    assert.equal(progressCalendar(await read(), "run")[0].distance, 3460)
    assert.equal((await getProfileHeader(other, now)).activityCount, 1)

    await save("Monday", "2026-12-20T18:30:00Z", 0, 60, 0)
    await save("Untimed", "2026-12-20T18:30:00Z", 123, 0, 0)
    assert.equal((await getWeeklyStreak(owner, timeZone, now)).weeks, 2)
    const current = progressCalendar(await read(), "all")[11]
    assert.deepEqual([current.count, current.timed, current.duration, current.activeDays], [2, 1, 60, 1])
    await pool.query(`
      INSERT INTO activities (user_id, type, title, distance, duration, elevation_gain, elevation_loss, created_at)
      SELECT $1, 'walk', 'Upload', 5, 0, 0, 0,
        ('2026-12-21 04:00:00+00'::timestamptz + (n / 3) * interval '1 microsecond')::timestamp
      FROM generate_series(1, 31) n
    `, [owner])
    const ids = new Set()
    let query = { timeZone, week: "2026-12-21" }
    for (let page = 0; page < 3; page++) {
      const batch = await history(query)
      assert.equal(batch.total, page === 0 ? 33 : null)
      for (const row of batch.items) {
        assert.equal(row.uploadDate, row.title === "Upload")
        assert.ok(!ids.has(row.id))
        ids.add(row.id)
      }
      if (page === 2) assert.equal(batch.next, null)
      else query = HistoryQuery.parse({ ...query, cursor: batch.next })
    }
    assert.equal(ids.size, 33)
    assert.equal(progressCalendar(await read(), "all")[11].count, ids.size)

    // The two 1:30s on the fall-back Sunday are different workouts in the same day.
    await save("EDT", "2026-11-01T05:30:00Z", 10, 60, 0)
    await save("EST", "2026-11-01T06:30:00Z", 10, 60, 0)
    const ny = "America/New_York"
    assert.equal((await history({ timeZone: ny, day: "2026-11-01" })).total, 2)
    assert.equal((await getProgress(owner, ny, now)).groups.find(g => g.date === "2026-11-01").count, 2)
  } finally {
    await pool.query('DELETE FROM "user" WHERE id = ANY($1::text[])', [[owner, other]])
  }
})
