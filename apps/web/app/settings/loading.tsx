import { LoadingPage, Skeleton } from "@/components/Skeleton"

export default function Loading() {
  return (
    <LoadingPage label="Loading settings" className="mx-auto w-full max-w-5xl px-4 py-7 sm:px-8 sm:py-12">
      <Skeleton className="mb-7 h-10 w-40 rounded-lg sm:h-12 sm:w-48" />
      <div className="grid items-start gap-6 md:grid-cols-[15rem_minmax(0,1fr)] md:gap-12">
        <div className="grid grid-cols-3 gap-1 md:grid-cols-1">
          {["account", "units", "appearance"].map(section => (
            <div key={section} className="flex flex-col items-center gap-1 p-3 md:flex-row md:gap-3">
              <Skeleton className="size-6 rounded" />
              <Skeleton className="h-4 w-3/4 rounded" />
            </div>
          ))}
        </div>
        <div className="md:border-l md:border-line md:pl-10">
          <Skeleton className="h-8 w-28 rounded" />
          <Skeleton className="mb-5 mt-1 h-5 w-3/5 rounded" />
          <div className="flex items-center gap-4 border-y border-line py-6">
            <Skeleton className="size-16 rounded-full" />
            <div className="flex-1">
              <Skeleton className="h-6 w-2/5 rounded" />
              <Skeleton className="mt-2 h-4 w-3/5 rounded" />
            </div>
          </div>
          <Skeleton className="mt-6 h-5 w-24 rounded" />
          <Skeleton className="mt-2 h-12 rounded-xl" />
        </div>
      </div>
    </LoadingPage>
  )
}
