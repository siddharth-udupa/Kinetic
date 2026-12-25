import { View } from "react-native"
import { TabBarFrame, TABS, TopBar } from "../shell/Navigation"
import { Loading, Metrics, Profile, Skeleton } from "./Skeleton"

export const streakContainer = "w-full max-w-[680px] self-center border-b border-line bg-surface px-3 py-5 mb-4 min-h-[152px]"

export function StreakSkeleton() {
  return (
    <>
      <Skeleton className="mb-4 ml-1 h-6 w-24 rounded" />
      <View className="flex-row items-center">
        <View className="mr-2 w-14 items-center gap-2">
          <Skeleton className="size-12 rounded-full" />
          <Skeleton className="h-3 w-9 rounded" />
        </View>
        {["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map(day => (
          <View key={day} className="flex-1 items-center gap-2 py-2">
            <Skeleton className="h-5 w-3 rounded" />
            <Skeleton className="aspect-square w-[90%] max-w-9 rounded-full" />
          </View>
        ))}
      </View>
    </>
  )
}

function FeedCard() {
  return (
    <View className="w-full max-w-[680px] self-center px-3 mb-4">
      <View className="rounded-2xl border border-line bg-surface">
        <View className="p-4">
          <View className="flex-row items-center gap-3">
            <View className="flex-1"><Profile /></View>
            <Skeleton className="size-10 rounded-xl" />
          </View>
          <Skeleton className="mt-4 h-5 w-12 rounded" />
          <Skeleton className="mt-1 h-6 w-3/5 rounded" />
          <View className="mt-4 py-3"><Metrics /></View>
        </View>
        <Skeleton className="mx-3 mb-3 h-56 rounded-xl" />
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

export function DashboardSkeleton() {
  return (
    <View className="flex-1 bg-page">
      <TopBar>
        {["add", "messages", "search", "notifications"].map(action => (
          <View key={action} className="size-11 items-center justify-center">
            <Skeleton className="size-6 rounded-full" />
          </View>
        ))}
      </TopBar>
      <Loading label="Loading your feed" fill>
        <View className="flex-1 overflow-hidden">
          <View className={streakContainer}><StreakSkeleton /></View>
          <FeedSkeleton />
        </View>
        <TabBarFrame>
          {TABS.map(tab => (
            <View key={tab.key} className="flex-1 items-center justify-center gap-2">
              <Skeleton className="size-7 rounded-full" />
              <Skeleton className="h-2.5 w-8 rounded" />
            </View>
          ))}
        </TabBarFrame>
      </Loading>
    </View>
  )
}
