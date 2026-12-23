import assert from "node:assert/strict"
import { createRequire } from "node:module"
import test from "node:test"

const require = createRequire(import.meta.url)
const { checkPageAccount, patchAccount, PAGE_ACCOUNT } = require("../lib/page-account.ts")
const { createPreferenceSaver } = require("../components/settings/preferenceSaver.ts")

test("an account header can reject a stale page without changing session ownership", () => {
  const url = "https://example.test/api/activities"
  const request = new Request(url, { headers: { [PAGE_ACCOUNT]: "original" } })
  assert.equal(checkPageAccount(request, "original"), undefined)
  assert.equal(checkPageAccount(request, "other").status, 403)
  assert.equal(checkPageAccount(new Request(url), "mobile"), undefined)
})

test("profile and preference patches keep their originating account and surface a switch", async t => {
  t.mock.method(globalThis, "fetch", (url, init) => {
    const request = new Request(new URL(url, "https://example.test"), init)
    assert.equal(request.method, "PATCH")
    assert.equal(request.headers.get(PAGE_ACCOUNT), "original")
    return checkPageAccount(request, "other") ?? Response.json({})
  })
  for (const url of ["/api/user", "/api/preferences"]) {
    assert.match(await patchAccount("original", url, {}, "Failed"), /Account changed/)
  }
})

function setup() {
  const requests = []
  const saving = []
  const failures = []
  const save = createPreferenceSaver(
    { theme: "system", weightUnit: "kg" },
    patch => new Promise(resolve => requests.push({ patch, resolve })),
    busy => saving.push(busy),
    (error, rollback) => failures.push({ error, rollback }),
  )
  return { save, requests, saving, failures }
}

test("rapid autosaves skip intermediate edits and ignore a superseded failure", async () => {
  const { save, requests, saving, failures } = setup()
  const pending = save("theme", "dark")
  await save("theme", "system")
  await save("theme", "light")
  assert.equal(requests.length, 1)
  requests[0].resolve("Failed")
  await Promise.resolve()
  assert.deepEqual(requests.map(r => r.patch), [{ theme: "dark" }, { theme: "light" }])
  requests[1].resolve(null)
  await pending
  assert.deepEqual(failures, [])
  assert.deepEqual(saving, [true, false])
})

test("failure restores the last confirmed value and other fields stay busy", async () => {
  const { save, requests, saving, failures } = setup()
  const first = save("theme", "dark")
  const weight = save("weightUnit", "lb")
  await save("theme", "light")
  requests[0].resolve(null)
  await Promise.resolve()
  requests[2].resolve("Failed")
  await first
  assert.deepEqual(failures, [{ error: "Failed", rollback: { theme: "dark" } }])
  assert.equal(saving.at(-1), true)
  requests[1].resolve(null)
  await weight
  assert.equal(saving.at(-1), false)
})

test("returning to the in-flight choice avoids a duplicate write", async () => {
  const { save, requests, failures } = setup()
  const pending = save("theme", "dark")
  await save("theme", "light")
  await save("theme", "dark")
  requests[0].resolve(null)
  await pending
  assert.equal(requests.length, 1)
  assert.deepEqual(failures, [])
})
