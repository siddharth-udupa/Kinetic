import type { PathDraft, PathResult } from "@repo/validation"
import { useCallback, useEffect, useState } from "react"

export function usePreview(draft: PathDraft, initial?: PathResult) {
  const [cache] = useState(() => new Map<PathDraft, PathResult>(initial ? [[draft, initial]] : []))
  const [state, setState] = useState<{ draft: PathDraft, result?: PathResult, error?: string }>({ draft, result: initial })
  const current = state.draft === draft
  const result = current && !state.error ? state.result : undefined

  const accept = useCallback((value: PathResult) => {
    const entries = cache
    entries.set(draft, value)
    if (entries.size > 25) entries.delete(entries.keys().next().value as PathDraft)
    setState({ draft, result: value })
  }, [draft, cache])

  const failed = current && Boolean(state.error)
  useEffect(() => {
    if (draft.points.length < 2) {
      setState({ draft })
      return
    }
    if (failed) return
    const hit = cache.get(draft)
    if (hit) {
      setState({ draft, result: hit })
      return
    }
    const controller = new AbortController()
    const timer = setTimeout(async () => {
      try {
        const response = await fetch("/api/routes/preview", {
          method: "POST", headers: { "content-type": "application/json" },
          body: JSON.stringify(draft), signal: AbortSignal.any([controller.signal, AbortSignal.timeout(5000)]),
        })
        const data = await response.json()
        if (controller.signal.aborted) return
        if (response.ok) accept(data)
        else setState(prev => ({ draft, result: prev.result, error: data.error }))
      } catch {
        if (!controller.signal.aborted) setState(prev => ({ draft, result: prev.result, error: "Connection lost or timed out." }))
      }
    }, 110)
    return () => {
      clearTimeout(timer)
      controller.abort()
    }
  }, [draft, accept, cache, failed])

  return {
    result, previous: draft.points.length >= 2 ? state.result : undefined,
    error: current ? state.error : undefined, accept,
    retry: () => setState({ draft }),
  }
}
