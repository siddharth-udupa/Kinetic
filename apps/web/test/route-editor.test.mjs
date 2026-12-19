import assert from "node:assert/strict"
import { createRequire } from "node:module"
import test from "node:test"

const { guardDraft } = createRequire(import.meta.url)("../components/map/editor/guardDraft.ts")
const editor = "https://example.test/maps/routes/new"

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
