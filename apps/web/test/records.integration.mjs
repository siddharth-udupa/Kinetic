// Opt in through run_testdb. Optionally pass two continuous, timed 5K+ GPX
// files in place of the synthetic tracks. No local filenames or GPS data are saved.
import assert from "node:assert/strict"
import { randomUUID } from "node:crypto"
import { readFileSync } from "node:fs"
import { createRequire } from "node:module"
import test from "node:test"

const require = createRequire(import.meta.url)
const { normalizeGpxActivity } = require("../lib/normalization/gpx.ts")
const { parserGPX, haversineDistance, matchSegment } = require("@repo/gpx")
const { db, CreateActivity, DeleteActivity, getPersonalRecords, getRecentRuns } = require("@repo/db")

function track(day, seconds) {
  const fixes = Array.from({ length: 601 }, (_, index) => {
    const time = new Date(Date.UTC(2025, 11, day, 0, 0, index * seconds))
    return `<trkpt lat="${index / 10000}" lon="0"><time>${time.toISOString()}</time></trkpt>`
  })
  return `<gpx><trk><trkseg>${fixes.join("")}</trkseg></trk></gpx>`
}

// Independent reference for uninterrupted tracks. Build a sorted set of all
// possible slope changes and locate each boundary by binary search.
function reference(xml, target) {
  const points = parserGPX(xml)
  const metres = [0]
  const times = points.map(point => point.time.getTime())
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1]
    const b = points[i]
    const seconds = (times[i] - times[i - 1]) / 1000
    const step = haversineDistance(a.lat, a.lng, b.lat, b.lng)
    assert.ok(!b.segmentStart && seconds > 0 && seconds <= 30 && step / seconds <= 12, "Use a continuous timed run")
    metres.push(metres[i - 1] + step)
  }
  function time(distance, start) {
    let low = 0
    let high = metres.length - 1
    while (high - low > 1) {
      const mid = Math.floor((low + high) / 2)
      if (metres[mid] < distance || (start && metres[mid] === distance)) low = mid
      else high = mid
    }
    if (metres[high] === metres[low]) return times[start ? high : low]
    const fraction = (distance - metres[low]) / (metres[high] - metres[low])
    return times[low] + fraction * (times[high] - times[low])
  }
  let best = Infinity
  for (const start of metres.flatMap(m => [m, m - target])) {
    if (start < 0 || start + target > metres.at(-1)) continue
    best = Math.min(best, time(start + target, false) - time(start, true))
  }
  return Math.round(best / 1000)
}

test("record ranking survives retry, ownership boundaries, rollback and deleting the winner", async t => {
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
  await pool.query(`INSERT INTO "user" (id, name, email, email_verified, created_at, updated_at)
    SELECT id, 'Record test', id || '@example.invalid', false, now(), now()
    FROM unnest($1::text[]) AS ids(id)`, [[owner, other]])
  try {
    const files = process.argv.slice(2)
    assert.ok(files.length === 0 || files.length === 2)
    const inputs = files.length ? files.map(path => readFileSync(path, "utf8")) : [track(1, 4), track(2, 5)]
    const timeZone = "Asia/Kolkata"
    const records = activityId => getPersonalRecords(owner, { timeZone, activityId })
    const expected = []
    for (const xmlContent of inputs) {
      const { streams, efforts, sections, ...data } = normalizeGpxActivity({ title: "Fixture", xmlContent })
      const activityId = randomUUID()
      const save = () => CreateActivity({ ...data, activityId, userId: owner }, streams, efforts, { sections, matchSegment })
      for (const item of efforts) {
        assert.equal(item.duration, reference(xmlContent, item.distance === 21098 ? 21097.5 : item.distance))
      }
      const duration = efforts.find(item => item.distance === 5000).duration
      expected.push({ activityId, duration })
      const [first, retry] = await Promise.all([save(), save()])
      assert.equal(first.activityId, retry.activityId)
      assert.equal((await records(activityId)).filter(item => item.kind === "timed").length, efforts.length)
      assert.deepEqual(await getPersonalRecords(other, { timeZone, activityId }), [])
      t.diagnostic(`${data.distance} m, verified ${efforts.length} distances, fastest 5K ${duration} s`)
    }
    const input = { userId: owner, type: "run", title: "Test", distance: 5000, duration: 800, elevationGain: 0, elevationLoss: 0 }
    const timed = { distance: 5000, duration: 800, startDistance: 0 }
    const invalidId = randomUUID()
    await assert.rejects(CreateActivity({ ...input, activityId: invalidId },
      { timeData: [], distanceData: [], altitudeData: [], speedData: [] }, [timed, timed]))
    assert.deepEqual(await records(invalidId), [])
    await CreateActivity({ ...input, userId: other }, undefined, [timed])
    await CreateActivity({ ...input, startTime: new Date(Date.now() + 86400000) }, undefined, [timed])
    const fastest = async () => (await records()).filter(row => row.distance === 5000)
    const best = await fastest()
    assert.deepEqual(best.map(row => row.rank), [1, 2])
    assert.deepEqual(best.map(row => ({ activityId: row.activityId, duration: row.value })), expected.sort((a, b) => a.duration - b.duration))
    assert.equal((await records(best[1].activityId)).find(row => row.distance === 5000).rank, 2)
    assert.equal(await DeleteActivity(best[0].activityId, other), null)
    await DeleteActivity(best[0].activityId, owner)
    const [promoted] = await fastest()
    assert.equal(promoted.activityId, best[1].activityId)
    assert.equal(promoted.rank, 1)
    for (const table of ["activity_streams", "activity_efforts", "activity_tracks"]) {
      const remaining = await pool.query(`SELECT 1 FROM ${table} WHERE activity_id = ANY($1)`, [[invalidId, best[0].activityId]])
      assert.equal(remaining.rowCount, 0)
    }
    await DeleteActivity(promoted.activityId, owner)
    const now = new Date("2025-02-01T21:00:00Z")
    const times = [1300, 1275, 1500, 500, 600]
    for (const [i, start] of [
      "2025-02-01T18:29:59Z", "2025-02-01T18:30:00Z", "2025-02-01T20:00:00Z",
      "2025-02-01T21:01:00Z", "2024-09-01T18:00:00Z",
    ].entries()) {
      await CreateActivity({ ...input, startTime: new Date(start) }, undefined, [{ ...timed, duration: times[i] }])
    }
    await CreateActivity({ ...input, userId: other, startTime: now }, undefined, [timed])
    await CreateActivity({ ...input, type: "ride", startTime: now }, undefined, [timed])
    const recent = await getRecentRuns(owner, timeZone, now)
    assert.deepEqual(recent.map(row => [row.date, row.duration]), [["2025-02-02", 1275], ["2025-02-01", 1300]])
  } finally {
    await pool.query('DELETE FROM "user" WHERE id = ANY($1)', [[owner, other]])
  }
})
