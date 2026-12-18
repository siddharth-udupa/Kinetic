import type { PathDraft, PathResult } from "@repo/validation"
import { useCallback, useEffect, useState } from "react"
import { routeRequest } from "@/lib/routes"

type Preview = { draft: PathDraft, result?: PathResult, error?: string }

// History retains immutable drafts by reference. Changing activity alone
// preserves that identity and never interrupts a request in flight.
export function usePreview(draft: PathDraft, initial?: PathResult) {
  const [cache] = useState(() => new Map<PathDraft, PathResult>(initial ? [[draft, initial]] : []))
  const [state, setState] = useState<Preview>({ draft, result: initial })
  const [retry, setRetry] = useState<{ draft: PathDraft }>()
  const accept = useCallback((result: PathResult) => {
    cache.set(draft, result)
    let size = 0
    const entries = Array.from(cache).reverse()
    for (const [index, [key, value]] of entries.entries()) {
      size += value.legs.reduce((sum, leg) => sum + leg.shape.length, 0)
      if (size > 2_000_000 || index >= 20) cache.delete(key)
    }
    setState({ draft, result })
  }, [draft, cache])

  useEffect(() => {
    if (draft.points.length < 2) {
      setState({ draft })
      return
    }
    const hit = cache.get(draft)
    if (hit) {
      setState({ draft, result: hit })
      return
    }
    const controller = new AbortController()
    const timer = setTimeout(async () => {
      try {
        const result = await routeRequest<PathResult>("/preview", {
          method: "POST", body: draft, signal: controller.signal,
        })
        if (!controller.signal.aborted) accept(result)
      } catch (error) {
        if (!controller.signal.aborted) {
          setState(prev => ({ draft, result: prev.result, error: (error as Error).message }))
        }
      }
    }, retry?.draft === draft ? 0 : 110)
    return () => {
      controller.abort()
      clearTimeout(timer)
    }
  }, [draft, cache, retry, accept])

  const current = state.draft === draft
  return {
    result: current && !state.error ? state.result : undefined,
    previous: draft.points.length >= 2 ? state.result : undefined,
    error: current ? state.error : undefined,
    accept,
    retry: () => {
      setState(prev => ({ draft, result: prev.result }))
      setRetry({ draft })
    },
  }
}
