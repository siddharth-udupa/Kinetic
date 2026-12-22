import { LoadingPage, Skeleton } from "@/components/Skeleton"

export default function Loading() {
  return (
    <LoadingPage label="Loading onboarding" className="flex min-h-[calc(100dvh-var(--shell-header-h))] flex-col px-6 pb-6 pt-3 sm:pt-5">
      <div className="mx-auto w-full max-w-xl pb-5">
        <Skeleton className="my-3 h-5 w-24 rounded" />
        <Skeleton className="h-1.5 rounded-full" />
      </div>
      <div className="m-auto w-full max-w-xl py-4">
        <Skeleton className="mb-8 size-14 rounded-2xl" />
        <Skeleton className="h-10 w-3/4 rounded-lg" />
        <Skeleton className="mt-3 h-5 rounded" />
        <div className="mt-8">
          {["record", "people", "progress"].map(item => (
            <div key={item} className="mb-5 flex gap-3.5">
              <Skeleton className="size-8 rounded-lg" />
              <div className="flex-1">
                <Skeleton className="h-5 w-2/5 rounded" />
                <Skeleton className="mt-2 h-4 w-5/6 rounded" />
              </div>
            </div>
          ))}
        </div>
        <Skeleton className="h-9 w-40 rounded-full" />
      </div>
      <Skeleton className="mx-auto h-14 w-full max-w-xl rounded-2xl" />
    </LoadingPage>
  )
}
