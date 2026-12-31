import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react"
import { AppState } from "react-native"
import { useActivityRevision } from "./useActivities"
import { ProfileError, profileRequest } from "@/lib/profileApi"
import { clearStreak } from "@/lib/streakCache"

// Other screens only publish successful writes. No athlete data lives here.
let revision = 0
const listeners = new Set<() => void>()
export function invalidateProfile() {
  revision++
  for (const listener of listeners) listener()
}
function subscribe(listener: () => void) {
  listeners.add(listener)
  return () => { listeners.delete(listener) }
}
const version = () => revision

function localCalendar() {
  return { day: new Date().toDateString(), zone: Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC" }
}

export function useProfileScope(userId: string, active: boolean) {
  const activities = useActivityRevision()
  const changes = useSyncExternalStore(subscribe, version, version)
  const [calendar, setCalendar] = useState(localCalendar)
  const [refreshId, setRefreshId] = useState(0)
  const refresh = useCallback(() => {
    clearStreak()
    setRefreshId(id => id + 1)
  }, [])

  useEffect(() => {
    if (!active) return
    let timer: ReturnType<typeof setTimeout>
    function update() {
      const next = localCalendar()
      setCalendar(old => old.zone === next.zone && old.day === next.day ? old : next)
      const midnight = new Date()
      midnight.setHours(24, 0, 0, 0)
      clearTimeout(timer)
      timer = setTimeout(update, Math.max(1000, midnight.getTime() - Date.now()))
    }
    update()
    const subscription = AppState.addEventListener("change", state => {
      if (state !== "active") return
      update()
      refresh()
    })
    return () => {
      clearTimeout(timer)
      subscription.remove()
    }
  }, [active, refresh])

  return { userId, active, zone: calendar.zone, refresh, revision: `${calendar.day}/${calendar.zone}/${activities}/${changes}/${refreshId}` }
}

export type ProfileScope = ReturnType<typeof useProfileScope>

// Background invalidations can stay pending while a sheet covers the list.
// Only a pull on this particular list should show Android's refresh overlay.
export function useProfileRefresh(scope: ProfileScope, loading: boolean) {
  const [pulled, setPulled] = useState(false)
  const refreshing = scope.active && loading && pulled
  useEffect(() => {
    if (!scope.active || !loading) setPulled(false)
  }, [scope.active, loading])
  const onRefresh = useCallback(() => {
    setPulled(true)
    scope.refresh()
  }, [scope.refresh])
  return { refreshing, onRefresh }
}

// Forms keep their own drafts. Sharing also rechecks ambiguous failures.
export function useProfileWrite(userId: string, onSaved = invalidateProfile, onFailure?: () => void) {
  const [pending, setPending] = useState(false)
  const [error, setError] = useState("")
  const request = useRef<{ userId: string, controller: AbortController } | null>(null)
  useEffect(() => {
    setPending(false)
    setError("")
    return () => {
      if (request.current?.userId !== userId) return
      request.current.controller.abort()
      request.current = null
    }
  }, [userId])

  async function send<T = object>(path: string, body: unknown, method: "PUT" | "POST" | "PATCH" | "DELETE" = "PUT") {
    if (request.current) return
    const controller = new AbortController()
    request.current = { userId, controller }
    setPending(true)
    setError("")
    try {
      const data = await profileRequest<T>(userId, path, { method, body, signal: controller.signal })
      if (controller.signal.aborted) return
      onSaved()
      return data
    } catch (error) {
      if (!controller.signal.aborted) {
        onFailure?.()
        setError(error instanceof ProfileError ? error.message : "Try again later.")
      }
    } finally {
      if (request.current?.controller === controller) {
        request.current = null
        setPending(false)
      }
    }
  }

  return { send, pending, error, clearError: () => setError("") }
}

type Result<T> = {
  key: string
  revision: string
  updated?: number
  data?: T
  error?: boolean
  loading: boolean
}

type Loader<T> = (userId: string, path: string, signal: AbortSignal) => Promise<T>
function request<T>(userId: string, path: string, signal: AbortSignal) {
  return profileRequest<T>(userId, path, { signal })
}

// A query owns one result. Retain it on transient failure only if all of its
// filters still match. Leaving the panel cancels work, never a completed page.
export function useProfileData<T>(
  { userId, active, revision }: ProfileScope, path: string, load: Loader<T> = request,
) {
  const key = JSON.stringify([userId, path])
  const [attempt, setAttempt] = useState(0)
  const token = `${revision}/${attempt}`
  const [state, setState] = useState<Result<T>>()
  const last = useRef<Result<T> | undefined>(undefined)
  const read = useRef<{ key: string, token: string, controller: AbortController } | null>(null)
  useEffect(() => {
    if (!active) return
    const previous = last.current?.key === key ? last.current : undefined
    if (previous?.revision === token && previous.updated && Date.now() - previous.updated < 300_000) {
      setState(previous)
      return
    }
    const controller = new AbortController()
    read.current = { key, token, controller }
    setState({ ...previous, key, revision: token, loading: true })
    load(userId, path, controller.signal).then(data => {
      if (controller.signal.aborted) return
      last.current = { key, revision: token, data, updated: Date.now(), loading: false }
      setState(last.current)
    }, () => {
      if (!controller.signal.aborted) setState({ ...previous, key, revision: token, loading: false, error: true })
    })
    return () => controller.abort()
  }, [active, key, load, path, token, userId])

  const retry = useCallback(() => setAttempt(value => value + 1), [])
  function replaceData(data: T) {
    // A foreground refresh can race a save. Never let an older GET overwrite
    // the PUT response or publish it into a different query.
    if (read.current?.key !== key) return
    if (read.current.token !== token) return retry()
    read.current.controller.abort()
    last.current = { key, revision: token, data, updated: Date.now(), loading: false }
    setState(last.current)
  }
  const result = state?.key === key ? state : undefined
  return { data: result?.data, error: result?.error, updated: result?.updated,
    loading: result?.revision !== token || result.loading, retry, replaceData }
}

type Page<Row> = { items: Row[], next: string | null, total: number | null }

export function useProfilePages<Row extends { id: string }>(scope: ProfileScope, path: string) {
  const first = useProfileData<Page<Row>>(scope, path)
  const [more, setMore] = useState<{ base: Page<Row>, page: Page<Row>, error?: boolean, loading?: boolean }>()
  const request = useRef<AbortController | null>(null)
  const page = more && more.base === first.data ? more : undefined
  const data = page?.page ?? first.data
  const ready = scope.active && !first.loading ? first.data : undefined
  useEffect(() => {
    if (ready) setMore(old => old?.base !== ready ? undefined : old.loading ? { ...old, loading: false } : old)
    return () => {
      request.current?.abort()
      request.current = null
    }
  }, [ready])

  async function loadMore() {
    const base = first.data
    if (!base || !data?.next || request.current || first.loading || !scope.active) return
    const controller = new AbortController()
    request.current = controller
    setMore({ base, page: data, loading: true })
    try {
      const url = `${path}${path.includes("?") ? "&" : "?"}cursor=${encodeURIComponent(data.next)}`
      const batch = await profileRequest<Page<Row>>(scope.userId, url, { signal: controller.signal })
      if (controller.signal.aborted) return
      const ids = new Set(data.items.map(item => item.id))
      setMore({ base, page: {
        items: [...data.items, ...batch.items.filter(row => !ids.has(row.id))],
        total: base.total, next: batch.next,
      } })
    } catch {
      if (!controller.signal.aborted) setMore({ base, page: data, error: true })
    } finally {
      if (request.current === controller) request.current = null
    }
  }
  return { ...first, data, loadMore, loadingMore: page?.loading, moreError: page?.error }
}
