import { LoadingPage, Skeleton } from "@/components/Skeleton"

export default function Loading() {
  return (
    <LoadingPage label="Loading route editor" className="flex h-[calc(100dvh-var(--shell-header-h))] flex-col bg-surface-muted min-[880px]:flex-row">
      <div className="mt-auto flex items-center justify-between gap-5 bg-surface p-4 min-[880px]:mt-0 min-[880px]:w-80 min-[880px]:flex-col min-[880px]:items-stretch min-[880px]:justify-start">
        <Skeleton className="hidden h-7 w-3/5 rounded min-[880px]:block" />
        <Skeleton className="hidden h-11 rounded-xl min-[880px]:block" />
        <Skeleton className="h-6 w-24 rounded" />
        <Skeleton className="h-11 w-28 rounded-xl min-[880px]:w-full" />
      </div>
    </LoadingPage>
  )
}
