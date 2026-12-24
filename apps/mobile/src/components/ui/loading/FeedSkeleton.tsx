import { View } from "react-native"
import { useSafeAreaInsets } from "react-native-safe-area-context"
import { TopBar } from "../shell/Navigation"
import { Loading, Metrics, Skeleton } from "./Skeleton"

export const streakContainer = "w-full max-w-[680px] self-center border-b border-line bg-surface px-3 py-2 mb-2"

export function StreakSkeleton() {
  return (
    <View className="flex-row items-center">
      <View className="items-center gap-2 border-r border-line pr-3 mr-1">
        <Skeleton className="h-5 w-8 rounded" />
        <Skeleton className="h-3 w-9 rounded" />
      </View>
      {["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map(day => (
        <View key={day} className="flex-1 items-center gap-1.5 py-1">
          <Skeleton className="h-3 w-5 rounded" />
          <Skeleton className="size-7 rounded-full" />
        </View>
      ))}
    </View>
  )
}

function FeedCard() {
  return (
    <View className="w-full max-w-[680px] self-center bg-surface mb-3 border-t border-line">
      <View className="px-5 pt-5">
        <View className="flex-row items-center justify-between">
          <Skeleton className="h-5 w-16 rounded" />
          <Skeleton className="h-3 w-2/5 rounded" />
        </View>
        <Skeleton className="mt-3 h-6 w-3/5 rounded" />
      </View>
      <Skeleton className="mt-5 h-52" />
      <View className="px-5 py-6"><Metrics /></View>
      <View className="mx-5 flex-row items-center gap-2 border-t border-line py-3">
        <Skeleton className="size-5 rounded-full" />
        <Skeleton className="h-3 w-1/3 rounded" />
        <Skeleton className="ml-auto h-3 w-1/4 rounded" />
      </View>
    </View>
  )
}

export function FeedSkeleton() {
  return (
    <>
      <FeedCard />
      <FeedCard />
    </>
  )
}

export function DashboardSkeleton({ label = "Loading your feed" }: { label?: string }) {
  const insets = useSafeAreaInsets()
  return (
    <View className="flex-1 bg-page">
      <TopBar trailing={<Skeleton className="size-10 rounded-xl" />} />
      <Loading label={label} fill>
        <View className="flex-1 overflow-hidden">
          <View className={streakContainer}><StreakSkeleton /></View>
          <FeedSkeleton />
        </View>
        <View className="flex-row justify-around border-t border-line bg-surface pt-4"
          style={{ paddingBottom: Math.max(insets.bottom, 10) + 8 }}>
          {["home", "maps", "record", "groups", "you"].map(tab => (
            <View key={tab} className="items-center gap-2">
              <Skeleton className={tab === "record" ? "-mt-5 size-12 rounded-full" : "size-7 rounded-lg"} />
              <Skeleton className="h-2.5 w-8 rounded" />
            </View>
          ))}
        </View>
      </Loading>
    </View>
  )
}
