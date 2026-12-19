import type { NearbyPoints, PathDraft, PathResult } from "@repo/validation"
import { useCallback, useEffect, useState } from "react"
import { routeRequest } from "@/lib/routes"

type Preview = {
  draft: PathDraft
  result?: PathResult
  error?: string
  suggestion?: NearbyPoints
  resultDraft?: PathDraft
}

// History retains immutable drafts by reference. Changing activity alone
// preserves that identity and never interrupts a request in flight.
export function usePreview(draft: PathDraft, initial?: PathResult) {
  const [cache] = useState(() => new Map<PathDraft, PathResult>(initial ? [[draft, initial]] : []))
  const [state, setState] = useState<Preview>({ draft, result: initial, resultDraft: draft })
  const [retry, setRetry] = useState<{ draft: PathDraft }>()
  const accept = useCallback((result: PathResult) => {
    cache.set(draft, result)
    let size = 0
    const entries = Array.from(cache).reverse()
    for (const [index, [key, value]] of entries.entries()) {
      size += value.legs.reduce((sum, leg) => sum + leg.shape.length, 0)
      if (size > 2_000_000 || index >= 20) cache.delete(key)
    }
    setState({ draft, result, resultDraft: draft })
  }, [draft, cache])

  useEffect(() => {
    if (draft.points.length < 2) {
      setState({ draft })
      return
    }
    const hit = cache.get(draft)
    if (hit) {
      setState({ draft, result: hit, resultDraft: draft })
      return
    }
    const controller = new AbortController()
    const timer = setTimeout(async () => {
      try {
        const result = await routeRequest<PathResult | NearbyPoints>("/preview", {
          method: "POST", body: { ...draft, suggestNearby: true }, signal: controller.signal,
        })
        if (controller.signal.aborted) return
        if ("nearby" in result) setState(prev => ({ ...prev, draft, error: undefined, suggestion: result }))
        else accept(result)
      } catch (error) {
        if (!controller.signal.aborted) {
          setState(prev => ({ ...prev, draft, error: (error as Error).message, suggestion: undefined }))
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
    // A retry clears the error while the previous route is still on screen.
    result: current && state.resultDraft === draft && !state.error && !state.suggestion ? state.result : undefined,
    resultDraft: state.resultDraft,
    previous: draft.points.length >= 2 ? state.result : undefined,
    error: current ? state.error : undefined,
    suggestion: current ? state.suggestion : undefined,
    accept,
    retry: () => {
      setState(prev => ({ ...prev, draft, error: undefined, suggestion: undefined }))
      setRetry({ draft })
    },
  }
}
