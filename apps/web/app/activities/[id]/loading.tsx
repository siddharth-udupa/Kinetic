import { LoadingPage, ProfileSkeleton, Skeleton } from "@/components/Skeleton"
import SummarySkeleton from "../SummarySkeleton"

export default function Loading() {
  return (
    <LoadingPage label="Loading activity" className="mx-auto w-full max-w-300 px-4 pb-16 pt-5 sm:px-8 sm:pt-8">
      <div className="mb-4 py-3"><Skeleton className="h-5 w-28 rounded" /></div>
      <SummarySkeleton />
      <div className="mt-8 flex flex-col items-start gap-8 lg:flex-row">
        <ProfileSkeleton />
        <div className="w-full lg:w-3/5">
          <Skeleton className="mb-5 h-7 w-44 rounded" />
          <Skeleton className="h-56 rounded-xl" />
        </div>
      </div>
    </LoadingPage>
  )
}
