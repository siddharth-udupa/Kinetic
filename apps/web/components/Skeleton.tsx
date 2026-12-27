import type { ReactNode } from "react"

export function LoadingPage({ label, className, children }: {
  label: string
  className: string
  children: ReactNode
}) {
  return (
    <main className={className}>
      <span role="status" className="sr-only">{label}</span>
      {children}
    </main>
  )
}

export function Skeleton({ className }: { className: string }) {
  return <div aria-hidden="true" className={`motion-safe:animate-pulse bg-line ${className}`} />
}

export function ProfileSkeleton() {
  return (
    <div className="flex flex-1 items-center gap-3">
      <Skeleton className="size-11 rounded-full" />
      <div className="flex-1">
        <Skeleton className="h-4 w-1/2 max-w-36 rounded" />
        <Skeleton className="mt-2 h-3 w-2/3 max-w-48 rounded" />
      </div>
    </div>
  )
}

export function MetricSkeleton() {
  return (
    <div>
      <Skeleton className="h-3 w-3/5 max-w-20 rounded" />
      <Skeleton className="mt-2 h-5 w-4/5 max-w-24 rounded" />
    </div>
  )
}
