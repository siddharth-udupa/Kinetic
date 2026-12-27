import { LoadingPage, MetricSkeleton, ProfileSkeleton, Skeleton } from "@/components/Skeleton"
import StreakSkeleton from "./StreakSkeleton"

function FeedCardSkeleton() {
  return (
    <div className="mb-6 rounded-2xl border border-line bg-surface">
      <div className="p-4 sm:p-7">
        <div className="flex items-center gap-3">
          <ProfileSkeleton />
          <Skeleton className="size-11 rounded-xl" />
        </div>
        <Skeleton className="mt-4 h-5 w-16 rounded" />
        <Skeleton className="mt-1 h-7 w-3/5 rounded" />
        <div className="mt-4 grid grid-cols-3 gap-3 py-4">
          <MetricSkeleton />
          <MetricSkeleton />
          <MetricSkeleton />
        </div>
      </div>
      <Skeleton className="mx-3 mb-3 h-56 rounded-xl sm:mx-5 sm:mb-5 sm:h-64" />
    </div>
  )
}

export default function Loading() {
  return (
    <LoadingPage label="Loading your feed" className="mx-auto w-full max-w-6xl px-4 py-7 sm:px-8 sm:py-12">
      <div className="mb-6 flex flex-wrap items-center justify-between gap-4">
        <Skeleton className="h-10 w-36 rounded-lg sm:h-12 sm:w-48" />
        <Skeleton className="h-11 w-28 rounded-full" />
      </div>
      <div className="grid items-start gap-8 lg:grid-cols-[minmax(0,1fr)_19rem] lg:gap-12">
        <div className="flex gap-5 lg:col-start-2 lg:row-start-1 lg:block" aria-hidden="true">
          <div className="mb-6 hidden rounded-2xl border border-line bg-surface p-4 lg:block">
            <Skeleton className="mb-4 h-7 w-36 rounded" />
            <StreakSkeleton />
          </div>
          <Skeleton className="h-5 w-24 rounded lg:my-8" />
          <Skeleton className="h-5 w-20 rounded" />
        </div>
        <div className="lg:col-start-1 lg:row-start-1">
          <FeedCardSkeleton />
          <FeedCardSkeleton />
        </div>
      </div>
    </LoadingPage>
  )
}
