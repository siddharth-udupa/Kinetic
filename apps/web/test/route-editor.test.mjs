import assert from "node:assert/strict"
import { createRequire } from "node:module"
import test from "node:test"

const { guardDraft } = createRequire(import.meta.url)("../components/map/editor/guardDraft.ts")
const { requestRoute } = createRequire(import.meta.url)("../app/api/routes/engine.ts")
const editor = "https://example.test/maps/routes/new"

test("the web API normalizes the engine URL and rejects invalid Vercel settings before fetch", async t => {
  const original = process.env
  process.env = { ...original, VERCEL_ENV: "preview", ROUTE_ENGINE_URL: "  engine.example.test/api/ " }
  t.after(() => { process.env = original })
  t.mock.method(console, "error", () => {})
  const fetch = t.mock.method(globalThis, "fetch", async () => Response.json({}))
  const send = () => requestRoute("loop", {}, new AbortController().signal)
  await send()
  assert.equal(fetch.mock.calls[0].arguments[0], "https://engine.example.test/api/loop")
  for (const value of ["", "http://localhost:8003", "ftp://invalid.test", "https://private.test/?secret"]) {
    process.env.ROUTE_ENGINE_URL = value
    const response = await send()
    assert.equal(response.status, 502)
    assert.doesNotMatch(await response.text(), /private|secret/)
  }
  assert.equal(fetch.mock.callCount(), 1)
  process.env.VERCEL_ENV = "development"
  delete process.env.ROUTE_ENGINE_URL
  await send()
  assert.equal(fetch.mock.calls[1].arguments[0], "http://localhost:8003/loop")
})

test("abandoning a loop or preview cancels the engine request while receiving its body", async t => {
  for (const endpoint of ["loop", "path"]) {
    const controller = new AbortController()
    let forwarded
    const fetch = t.mock.method(globalThis, "fetch", async (_url, { signal }) => {
      forwarded = signal
      return new Response(new ReadableStream({
        start(stream) {
          signal.addEventListener("abort", () => stream.error(signal.reason), { once: true })
        },
      }))
    })
    const pending = requestRoute(endpoint, {}, controller.signal)
    await Promise.resolve()
    controller.abort()
    assert.equal(forwarded.aborted, true)
    assert.equal((await pending).status, 499)
    assert.equal(fetch.mock.callCount(), 1)
    fetch.mock.restore()
  }
})

test("routing preserves backpressure, hides upstream details and handles broken response streams", async t => {
  t.mock.method(console, "error", () => {})
  const replies = [
    Response.json({}, { status: 429, headers: { "retry-after": "2" } }),
    Response.json({ error: "internal diagnostic" }, { status: 500 }),
    new Response(new ReadableStream({ start(stream) { stream.error(new Error("disconnected")) } })),
  ]
  const fetch = t.mock.method(globalThis, "fetch", async () => replies.shift())
  const send = () => requestRoute("loop", {}, new AbortController().signal)
  const busy = await send()
  assert.equal(busy.status, 429)
  assert.equal(busy.headers.get("retry-after"), "2")
  const failure = await send()
  assert.equal(failure.status, 502)
  assert.doesNotMatch(await failure.text(), /internal diagnostic/)
  assert.equal((await send()).status, 502)
  assert.equal(fetch.mock.callCount(), 3)
})

function tab() {
  const movements = []
  const browser = Object.assign(new EventTarget(), {
    document: new EventTarget(),
    location: new URL(editor),
    navigation: { currentEntry: { index: 3 } },
    history: {
      state: { page: "editor" },
      go(delta) { movements.push(delta) },
      pushState(state, _, url) { movements.push({ state, url }) },
    },
    confirm: () => false,
  })
  return { browser, movements }
}

test("cancelled Back and Forward restore the same entry before the router can discard edits", () => {
  for (const destination of [1, 2, 4]) {
    const { browser, movements } = tab()
    const cleanup = guardDraft(browser)
    let navigations = 0
    browser.addEventListener("popstate", () => navigations++)
    browser.location.pathname = "/maps"
    browser.navigation.currentEntry.index = destination
    browser.dispatchEvent(new Event("popstate"))
    assert.deepEqual(movements, [3 - destination])
    browser.location.href = editor
    browser.navigation.currentEntry.index = 3
    browser.dispatchEvent(new Event("popstate"))
    assert.equal(navigations, 0)
    browser.confirm = () => true
    browser.location.pathname = "/maps"
    browser.dispatchEvent(new Event("popstate"))
    assert.equal(navigations, 1)
    cleanup()
  }
})

test("legacy navigation restores router state, and cleaning up releases unload protection", () => {
  const { browser, movements } = tab()
  delete browser.navigation
  const cleanup = guardDraft(browser)
  browser.location.pathname = "/dashboard"
  browser.history.state = { page: "dashboard" }
  browser.dispatchEvent(new Event("popstate"))
  assert.deepEqual(movements, [{ state: { page: "editor" }, url: editor }])
  const unload = () => browser.dispatchEvent(new Event("beforeunload", { cancelable: true }))
  assert.equal(unload(), false)
  cleanup()
  assert.equal(unload(), true)
  browser.dispatchEvent(new Event("popstate"))
  assert.equal(movements.length, 1)
})

test("signing out from the header requires a decision before clearing the session", () => {
  const { browser } = tab()
  const cleanup = guardDraft(browser)
  const signOut = () => browser.dispatchEvent(new Event("before-sign-out", { cancelable: true }))
  assert.equal(signOut(), false)
  browser.confirm = () => true
  assert.equal(signOut(), true)
  cleanup()
  browser.confirm = () => false
  assert.equal(signOut(), true)
})
