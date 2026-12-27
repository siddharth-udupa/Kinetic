import { MetricSkeleton, Skeleton } from "@/components/Skeleton"

export default function SummarySkeleton({ preview = false }: { preview?: boolean }) {
  return (
    <div className="grid overflow-hidden rounded-3xl border border-line bg-surface lg:grid-cols-[2fr_3fr]">
      <div className="flex flex-col justify-center gap-6 p-5 sm:p-8 xl:p-10">
        <div>
          <Skeleton className="h-5 w-3/5 rounded" />
          <Skeleton className="mt-3 h-9 w-4/5 rounded-lg sm:h-11" />
        </div>
        <div className="grid grid-cols-2 gap-x-4 gap-y-5 border-t border-line pt-5">
          <MetricSkeleton />
          <MetricSkeleton />
          <MetricSkeleton />
          <MetricSkeleton />
        </div>
        {preview && <Skeleton className="h-11 w-36 rounded-full" />}
      </div>
      <Skeleton className="min-h-64 sm:min-h-80 lg:min-h-100" />
    </div>
  )
}
