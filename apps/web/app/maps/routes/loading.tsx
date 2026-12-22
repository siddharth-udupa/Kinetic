import { LoadingPage, MetricSkeleton, Skeleton } from "@/components/Skeleton"

function RouteSkeleton() {
  return (
    <div className="rounded-2xl border border-line bg-surface p-3 shadow-card sm:p-5">
      <Skeleton className="h-7 w-2/5 rounded" />
      <div className="mb-4 mt-3 grid max-w-60 grid-cols-2 gap-6">
        <MetricSkeleton />
        <MetricSkeleton />
      </div>
      <Skeleton className="h-56 rounded-xl sm:h-64" />
    </div>
  )
}

export default function Loading() {
  return (
    <LoadingPage label="Loading saved routes" className="mx-auto w-full max-w-3xl px-5 py-10">
      <Skeleton className="h-6 w-14 rounded" />
      <div className="my-6 flex items-center justify-between gap-3">
        <Skeleton className="h-8 w-28 rounded" />
        <Skeleton className="h-11 w-32 rounded-xl" />
      </div>
      <div className="space-y-5">
        <RouteSkeleton />
        <RouteSkeleton />
      </div>
    </LoadingPage>
  )
}
