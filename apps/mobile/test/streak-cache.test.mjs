import assert from "node:assert/strict"
import { beforeEach, test } from "node:test"
import { clearStreak, readStreak } from "../src/lib/streakCache.ts"

beforeEach(() => clearStreak())

const result = () => ({ now: Date.now(), weeks: 1, workouts: [] })

test("rapid Home returns share pending and completed reads", async () => {
  let calls = 0
  const read = () => readStreak("a", "UTC", async () => {
    calls++
    return result()
  })
  const first = read()
  assert.equal(read(), first)
  await first
  for (let i = 0; i < 10; i++) await read()
  assert.equal(calls, 1)
})

test("account, zone, expiry and local midnight each require a new read", async t => {
  let now = new Date(2026, 5, 1, 23, 54).getTime()
  t.mock.method(Date, "now", () => now)
  let calls = 0
  const read = (user, zone) => readStreak(user, zone, async () => {
    calls++
    return result()
  })
  await read("a", "UTC")
  await read("b", "UTC")
  await read("b", "Asia/Kolkata")
  now += 5 * 60_000
  await read("b", "Asia/Kolkata")
  now += 60_000
  await read("b", "Asia/Kolkata")
  assert.equal(calls, 5)
})

test("a late read cannot replace a refresh, and failed reads are retryable", async () => {
  let finish
  const old = readStreak("a", "UTC", () => new Promise(resolve => { finish = resolve }))
  clearStreak()
  const fresh = await readStreak("a", "UTC", async () => result())
  finish(result())
  await old
  assert.equal(await readStreak("a", "UTC", assert.fail), fresh)
  clearStreak()
  await assert.rejects(readStreak("a", "UTC", async () => { throw Error("offline") }))
  assert.equal(await readStreak("a", "UTC", async () => fresh), fresh)
})
