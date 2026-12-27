import { LoadingPage, MetricSkeleton, Skeleton } from "@/components/Skeleton"
import SummarySkeleton from "./SummarySkeleton"

export default function Loading() {
  return (
    <LoadingPage label="Loading activities" className="mx-auto w-full max-w-300 px-4 py-7 sm:px-8 sm:py-12">
      <div className="mb-7 flex flex-wrap items-center justify-between gap-4">
        <Skeleton className="h-9 w-44 rounded-lg sm:h-12 sm:w-64" />
        <Skeleton className="h-11 w-36 rounded-full" />
      </div>
      <SummarySkeleton preview />
      <Skeleton className="mb-3 mt-10 h-8 w-48 rounded" />
      {["first", "second", "third"].map(row => (
        <div key={row} className="grid grid-cols-[4rem_1fr_auto] items-center gap-x-4 gap-y-3 border-t border-line py-5 md:grid-cols-[6rem_1fr_45%_auto] md:px-3">
          <Skeleton className="h-14 rounded-lg" />
          <div>
            <Skeleton className="h-4 w-2/3 max-w-48 rounded" />
            <Skeleton className="mt-2 h-5 w-4/5 max-w-60 rounded" />
          </div>
          <div className="col-span-full grid grid-cols-3 gap-2 md:col-span-1">
            <MetricSkeleton />
            <MetricSkeleton />
            <MetricSkeleton />
          </div>
          <Skeleton className="col-start-3 row-start-1 size-4 rounded md:col-start-4" />
        </div>
      ))}
    </LoadingPage>
  )
}
