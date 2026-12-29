// For opt-in integration suites run with run_testdb from apps/web.
import assert from "node:assert/strict"
import { randomBytes, randomUUID } from "node:crypto"
import { createRequire } from "node:module"

const require = createRequire(import.meta.url)
const { NextRequest } = require("next/server")
const base = "http://127.0.0.1:3196"

export async function profileFixtures(t) {
  const url = new URL(process.env.DATABASE_URL)
  assert.ok(["postgres:", "postgresql:"].includes(url.protocol) && url.hostname === "127.0.0.1"
    && (url.port || "5432") === "5432" && url.pathname === "/testdb" && url.username === "agent_test"
    && !url.search && !url.hash, "Use run_testdb")
  process.env.BETTER_AUTH_URL = base
  process.env.BETTER_AUTH_SECRET = randomBytes(48).toString("hex")
  const { db, CreateActivity } = require("@repo/db")
  const pool = db.$client
  const ids = []
  t.after(async () => {
    try {
      if (ids.length) await pool.query('DELETE FROM "user" WHERE id = ANY($1::text[])', [ids])
    } finally {
      await pool.end()
    }
  })
  const identity = await pool.query("SELECT current_database(), current_user")
  assert.deepEqual(identity.rows, [{ current_database: "testdb", current_user: "agent_test" }])
  const { auth } = require("../lib/auth.ts")

  async function athlete(name) {
    const email = `${randomUUID()}@example.invalid`
    const response = await auth.api.signUpEmail({
      body: { email, name, password: randomBytes(24).toString("hex") }, asResponse: true,
    })
    assert.equal(response.status, 200)
    const { user } = await response.json()
    ids.push(user.id)
    const cookie = response.headers.getSetCookie().map(value => value.split(";")[0]).join("; ")
    async function call(handler, input = "", status = 200, headers = { cookie }, method = "PUT") {
      const query = typeof input === "string"
      const request = new NextRequest(`${base}/api/profile${query ? input : ""}`, {
        headers, method: query ? "GET" : method, body: query ? undefined : JSON.stringify(input),
      })
      const result = await handler(request)
      assert.equal(result.status, status)
      if (status === 200) assert.equal(result.headers.get("cache-control"), "private, no-store")
      return result.json()
    }
    return { id: user.id, name, call, cookie }
  }
  return { pool, athlete, ids, CreateActivity }
}
