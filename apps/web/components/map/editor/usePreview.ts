import type { NearbyPoints, PathDraft, PathResult } from "@repo/validation"
import { useCallback, useEffect, useState } from "react"

export function usePreview(accountId: string, draft: PathDraft, initial?: PathResult) {
  const [cache] = useState(() => new Map<PathDraft, PathResult>(initial ? [[draft, initial]] : []))
  const [state, setState] = useState<{ draft: PathDraft, result?: PathResult }>({ draft, result: initial })
  const [failure, setFailure] = useState<{ draft: PathDraft, message?: string, suggestion?: NearbyPoints }>()
  const issue = failure?.draft === draft ? failure : undefined

  const accept = useCallback((value: PathResult) => {
    const entries = cache
    entries.set(draft, value)
    if (entries.size > 25) entries.delete(entries.keys().next().value as PathDraft)
    setState({ draft, result: value })
  }, [draft, cache])

  useEffect(() => {
    if (draft.points.length < 2) {
      setState({ draft })
      return
    }
    if (issue) return
    const hit = cache.get(draft)
    if (hit) {
      setState({ draft, result: hit })
      return
    }
    const controller = new AbortController()
    const timer = setTimeout(async () => {
      try {
        const response = await fetch("/api/routes/preview", {
          method: "POST", headers: { "content-type": "application/json", "x-route-account": accountId },
          body: JSON.stringify({ ...draft, suggestNearby: true }), signal: AbortSignal.any([controller.signal, AbortSignal.timeout(5000)]),
        })
        const data = await response.json()
        if (controller.signal.aborted) return
        if (response.ok && data.nearby) setFailure({ draft, suggestion: data })
        else if (response.ok) accept(data)
        else setFailure({ draft, message: data.error || "Routing unavailable. Try again." })
      } catch {
        if (!controller.signal.aborted) setFailure({ draft, message: "Connection lost or timed out." })
      }
    }, 110)
    return () => {
      clearTimeout(timer)
      controller.abort()
    }
  }, [accountId, draft, accept, cache, issue])

  return {
    result: state.draft === draft && !issue ? state.result : undefined,
    previous: draft.points.length >= 2 ? state.result : undefined,
    error: issue?.message, suggestion: issue?.suggestion, accept, retry: () => setFailure(undefined),
  }
}
