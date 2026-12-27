import { LoadingPage, Skeleton } from "@/components/Skeleton"

export default function Loading() {
  return (
    <LoadingPage label="Loading onboarding" className="mx-auto flex min-h-[calc(100dvh-var(--shell-header-h))] w-full max-w-xl flex-col px-4 pb-4 sm:px-5 sm:pb-6">
      <div className="flex items-center gap-4 py-4 sm:py-6">
        <Skeleton className="h-5 w-20 rounded" />
        <Skeleton className="h-1.5 flex-1 rounded-full" />
      </div>
      <div className="my-auto flex flex-col items-center py-4">
        <Skeleton className="mb-6 h-20 w-44 rounded-xl" />
        <Skeleton className="h-9 w-3/4 rounded-lg" />
        <Skeleton className="mt-3 h-5 w-44 rounded" />
      </div>
      <Skeleton className="h-12 rounded-xl" />
    </LoadingPage>
  )
}
