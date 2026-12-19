"use client"

import { distanceUnitLabel, metersToDistance } from "@repo/units"
import { ChevronRight, Route } from "lucide-react"
import Link from "next/link"
import { lazy, memo, Suspense, useCallback, useEffect, useRef, useState } from "react"
import type { RouteBatch } from "@repo/validation"
import { useSession } from "@/lib/auth-client"
import DeleteRoute from "./editor/DeleteRoute"

const PreviewMap = lazy(() => import("./Map"))
type Unit = "metric" | "imperial"
type Summary = RouteBatch["routes"][number]

function RoutePreview({ line }: { line: string }) {
  const container = useRef<HTMLDivElement>(null)
  const [visible, setVisible] = useState(false)

  useEffect(() => {
    const node = container.current
    if (!node) return
    // Skip cards passed during a fast scroll. Leaving view unmounts MapClient,
    // which releases its WebGL context and cancels outstanding tile requests.
    let timer: number
    const observer = new IntersectionObserver(([entry]) => {
      window.clearTimeout(timer)
      if (entry.isIntersecting) timer = window.setTimeout(() => setVisible(true), 200)
      else setVisible(false)
    })
    observer.observe(node)
    return () => {
      observer.disconnect()
      window.clearTimeout(timer)
    }
  }, [])

  return <div ref={container} aria-hidden="true" className="relative h-56 overflow-hidden rounded-xl border border-line bg-surface-muted sm:h-64">
    <Route className="absolute inset-0 m-auto text-ink-muted" size={28} />
    {visible && <Suspense fallback={null}>
      <PreviewMap encodedPolyline={line} isStatic isChangeable={false} />
    </Suspense>}
  </div>
}

const RouteCard = memo(function RouteCard({ route, unit, onDelete, accountId }: {
  route: Summary, unit: Unit, onDelete: (id: string) => void, accountId: string
}) {
  const minutes = Math.ceil(route.duration / 60)
  return <article className="relative rounded-2xl border border-line bg-surface shadow-card">
    <Link href={`/maps/routes/${route.id}`} prefetch={false}
      className="group block rounded-2xl p-3 focus-visible:outline-2 focus-visible:outline-accent sm:p-5">
      <div className="mb-4 pr-12">
        <h2 className="flex items-center gap-1 text-lg font-semibold tracking-tight group-hover:text-accent-text">
          <span className="truncate">{route.name}</span>
          <ChevronRight size={17} className="shrink-0 text-ink-muted" aria-hidden />
        </h2>
        <dl className="mt-3 flex gap-6 text-sm tabular-nums">
          <div>
            <dt className="text-xs text-ink-secondary">Distance</dt>
            <dd className="font-semibold">{metersToDistance(route.distance, unit)} {distanceUnitLabel(unit)}</dd>
          </div>
          <div className="border-l border-line pl-6">
            <dt className="text-xs text-ink-secondary">Estimated time</dt>
            <dd className="font-semibold">{minutes >= 60 && `${Math.floor(minutes / 60)} h `}{minutes % 60} min</dd>
          </div>
        </dl>
      </div>
      {route.line && <RoutePreview line={route.line} />}
    </Link>
    <div className="absolute right-2 top-1 sm:right-3 sm:top-3">
      <DeleteRoute accountId={accountId} id={route.id} name={route.name} revision={route.revision} onDelete={onDelete} />
    </div>
  </article>
})

export default function RouteFeed({ accountId, initial, unit }: { accountId: string, initial: RouteBatch, unit: Unit }) {
  const { data: session, isPending } = useSession()
  const switched = !isPending && session?.user.id !== accountId
  const [routes, setRoutes] = useState(initial.routes)
  const [next, setNext] = useState(initial.next)
  const [status, setStatus] = useState<"idle" | "loading" | "error">("idle")
  const sentinel = useRef<HTMLDivElement>(null)
  const request = useRef<AbortController | null>(null)

  const remove = useCallback((id: string) => {
    setRoutes(current => current.filter(route => route.id !== id))
  }, [])

  const loadMore = useCallback(async () => {
    if (!next || request.current) return
    const controller = new AbortController()
    request.current = controller
    setStatus("loading")
    try {
      const response = await fetch(`/api/routes/feed?${new URLSearchParams(next)}`, {
        headers: { "x-route-account": accountId },
        signal: AbortSignal.any([controller.signal, AbortSignal.timeout(15000)]),
      })
      if (!response.ok) throw new Error("Route request failed")
      const batch: RouteBatch = await response.json()
      if (controller.signal.aborted) return
      setRoutes(current => [...current, ...batch.routes])
      setNext(batch.next)
      setStatus("idle")
    } catch {
      if (!controller.signal.aborted) setStatus("error")
    } finally {
      if (request.current === controller) request.current = null
    }
  }, [accountId, next])

  useEffect(() => () => request.current?.abort(), [])

  useEffect(() => {
    if (switched || !sentinel.current || !next || status !== "idle") return
    const observer = new IntersectionObserver(([entry]) => {
      if (entry.isIntersecting) void loadMore()
    }, { rootMargin: "0px 0px 400px" })
    observer.observe(sentinel.current)
    return () => observer.disconnect()
  }, [next, status, loadMore, switched])

  if (switched) return <p role="alert">Account changed. Reload to see your routes.</p>

  return <div className="space-y-5">
    {!routes.length && !next && <p className="text-ink-secondary">Your private routes appear here when you save them.</p>}
    {routes.map(route => <RouteCard key={route.id} accountId={accountId} route={route} unit={unit} onDelete={remove} />)}
    {next && <div ref={sentinel} className="text-center text-sm" aria-live="polite">
      {status === "error" && <p className="text-danger-text">Couldn’t load more routes.</p>}
      <button type="button" disabled={status === "loading"} onClick={loadMore}
        className="p-3 font-semibold text-accent-text disabled:text-ink-secondary">
        {status === "loading" ? "Loading routes…" : status === "error" ? "Try again" : "Load more routes"}
      </button>
    </div>}
  </div>
}
