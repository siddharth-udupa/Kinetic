import { LoadingPage, Skeleton } from "@/components/Skeleton"

function MapActionSkeleton() {
  return (
    <div className="flex items-center gap-3 border-b border-line p-2">
      <Skeleton className="size-10 rounded-xl" />
      <div>
        <Skeleton className="h-5 w-28 rounded" />
        <Skeleton className="mt-1 hidden h-4 w-44 rounded sm:block" />
      </div>
    </div>
  )
}

export default function Loading() {
  return (
    <LoadingPage label="Loading map" className="h-[calc(100dvh-var(--shell-header-h))] bg-surface-muted p-3 sm:p-6">
      <div className="w-fit rounded-2xl bg-surface shadow-card">
        <MapActionSkeleton />
        <MapActionSkeleton />
        <div className="p-3"><Skeleton className="mx-auto h-5 w-20 rounded" /></div>
      </div>
    </LoadingPage>
  )
}
