import { Skeleton } from "@/components/Skeleton"

export default function StreakSkeleton() {
  return (
    <div className="h-36">
      <span className="sr-only" role="status">Loading this week</span>
      <Skeleton className="h-7 w-2/5 rounded" />
      <div className="my-4 grid grid-cols-7 justify-items-center">
        {["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map(day => (
          <div key={day}>
            <Skeleton className="mx-auto h-4 w-6 rounded" />
            <Skeleton className="mt-1.5 size-8 rounded-full" />
          </div>
        ))}
      </div>
      <Skeleton className="h-4 w-2/3 rounded" />
    </div>
  )
}
