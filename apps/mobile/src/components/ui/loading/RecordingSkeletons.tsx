import { View } from "react-native"
import { useSafeAreaInsets } from "react-native-safe-area-context"
import { Loading, Metrics, Skeleton } from "./Skeleton"

export function RecorderControlsSkeleton() {
  const insets = useSafeAreaInsets()
  return (
    <Loading label="Restoring recording">
      <View className="mx-3 mb-2 gap-6 rounded-2xl bg-surface p-5">
        <Skeleton className="h-4 w-2/5 self-center rounded" />
        <Metrics centered />
      </View>
      <View className="flex-row items-center gap-6 rounded-t-2xl bg-surface p-5"
        style={{ paddingBottom: Math.max(insets.bottom + 14, 24) }}>
        <Skeleton className="size-14 rounded-2xl" />
        <Skeleton className="h-16 flex-1 rounded-full" />
      </View>
    </Loading>
  )
}

export function ReviewSkeleton() {
  return (
    <Loading label="Loading recorded activity" fill>
      <View className="gap-6 px-4 pt-3">
        <Skeleton className="h-48 rounded-2xl" />
        <View className="gap-5 px-1">
          <Skeleton className="h-5 w-24 rounded" />
          <Metrics centered />
          <Skeleton className="h-4 w-14 rounded" />
          <Skeleton className="h-14 rounded-xl" />
          <Skeleton className="h-4 w-24 rounded" />
          <Skeleton className="h-28 rounded-xl" />
        </View>
      </View>
    </Loading>
  )
}
