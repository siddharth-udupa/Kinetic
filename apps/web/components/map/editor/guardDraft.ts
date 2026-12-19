// Next handles same-document Back and Forward in a bubbling popstate listener.
// Capture it before the router unmounts the editor. By then the URL has already
// changed, so cancelling must also return the browser to the editor entry.
export function guardDraft(browser: Window = window) {
  const { history, location, document } = browser
  const navigation = (browser as Window & { navigation?: { currentEntry: NavigationHistoryEntry | null } }).navigation
  const url = new URL(location.href)
  const state = history.state
  const index = navigation?.currentEntry?.index
  let restoring = false
  const discard = () => browser.confirm("Leave without saving this route?")

  function traverse(event: PopStateEvent) {
    if (restoring && location.href === url.href) {
      restoring = false
      event.stopImmediatePropagation()
      return
    }
    if (location.pathname === url.pathname || discard()) return
    event.stopImmediatePropagation()
    const current = navigation?.currentEntry?.index
    if (index !== undefined && current !== undefined && index !== current) {
      restoring = true
      history.go(index - current)
    } else {
      // Older browsers expose no traversal direction or entry index.
      history.pushState(state, "", url.href)
    }
  }

  function navigate(event: MouseEvent) {
    if (event.button || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return
    const link = event.target instanceof Element && event.target.closest<HTMLAnchorElement>("a[href]")
    if (!link || link.target === "_blank" || link.hasAttribute("download")) return
    if (link.origin !== url.origin || link.pathname === url.pathname || discard()) return
    event.preventDefault()
    event.stopPropagation()
  }

  function leave(event: BeforeUnloadEvent) { event.preventDefault() }
  function signOut(event: Event) { if (!discard()) event.preventDefault() }
  browser.addEventListener("before-sign-out", signOut)
  browser.addEventListener("beforeunload", leave)
  browser.addEventListener("popstate", traverse, { capture: true })
  document.addEventListener("click", navigate, { capture: true })
  return () => {
    browser.removeEventListener("before-sign-out", signOut)
    browser.removeEventListener("beforeunload", leave)
    browser.removeEventListener("popstate", traverse, { capture: true })
    document.removeEventListener("click", navigate, { capture: true })
  }
}
