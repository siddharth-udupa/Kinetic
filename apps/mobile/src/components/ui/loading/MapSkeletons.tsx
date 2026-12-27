import { Ionicons } from "@expo/vector-icons"
import { Pressable, View } from "react-native"
import { useSafeAreaInsets } from "react-native-safe-area-context"
import { useTheme } from "@/hooks/useTheme"
import { Loading, Metrics, Profile, Skeleton } from "./Skeleton"

export function MapSkeleton() {
  const insets = useSafeAreaInsets()
  return (
    <Loading label="Loading map" fill>
      <View className="flex-1 justify-between bg-surface-muted" style={{ paddingTop: insets.top + 10 }}>
        <View style={{ marginLeft: insets.left + 12 }} className="h-11 w-28 items-center justify-center rounded-full bg-surface">
          <Skeleton className="h-4 w-20 rounded" />
        </View>
        <View className="rounded-t-3xl bg-surface px-4">
          <Skeleton className="my-2.5 h-1 w-10 self-center rounded-full" />
          <View className="flex-row items-center justify-between gap-2 pb-3.5">
            <Skeleton className="h-5 w-28 rounded" />
            <Skeleton className="ml-auto h-11 w-28 rounded-full" />
            <Skeleton className="size-11 rounded-full" />
          </View>
        </View>
      </View>
    </Loading>
  )
}

function RouteCard() {
  return (
    <View className="mb-4 overflow-hidden rounded-2xl border border-line bg-surface">
      <Skeleton className="h-52" />
      <View className="flex-row items-center p-4">
        <View className="flex-1 gap-2">
          <Skeleton className="h-5 w-3/5 rounded" />
          <Skeleton className="h-4 w-2/5 rounded" />
        </View>
        <Skeleton className="size-6 rounded" />
      </View>
    </View>
  )
}

export function RoutesSkeleton() {
  return (
    <Loading label="Loading saved routes">
      <RouteCard />
      <RouteCard />
    </Loading>
  )
}

function ActivitySheet() {
  return (
    <View className="h-1/2 overflow-hidden rounded-t-[28px] bg-activity-panel px-5">
      <View className="my-2.5 h-1 w-10 self-center rounded-full bg-activity-handle" />
      <View className="h-11 flex-row items-center gap-2">
        <Skeleton className="size-6 rounded-full" />
        <Skeleton className="h-6 w-1/2 rounded" />
      </View>
      <View className="mt-2 flex-row gap-4">
        {["distance", "duration"].map(metric => (
          <View key={metric} className="flex-1 gap-2">
            <Skeleton className="h-3 w-1/2 rounded" />
            <Skeleton className="h-8 w-3/4 rounded" />
            <Skeleton className="mt-2 h-3 w-1/2 rounded" />
            <Skeleton className="h-5 w-3/5 rounded" />
          </View>
        ))}
      </View>
      <View className="mb-9 mt-8 flex-row gap-4">
        {["overview", "analysis", "segments", "efforts"].map(tab => (
          <Skeleton key={tab} className="h-4 flex-1 rounded" />
        ))}
      </View>
      <Profile />
      <Skeleton className="mt-5 h-4 w-4/5 rounded" />
    </View>
  )
}

function RouteEditor() {
  const insets = useSafeAreaInsets()
  return (
    <View className="flex-1 justify-between bg-surface-muted">
      <View className="flex-row justify-end gap-2" style={{ paddingTop: insets.top + 10, paddingRight: insets.right + 14 }}>
        {["saved", "style", "fit"].map(tool => <Skeleton key={tool} className="size-11 rounded-full" />)}
      </View>
      <View>
        <View className="mb-4 flex-row justify-center gap-2">
          <Skeleton className="h-12 w-40 rounded-full" />
          <Skeleton className="size-11 rounded-full" />
          <Skeleton className="size-11 rounded-full" />
        </View>
        <View className="rounded-t-3xl bg-surface px-4" style={{ paddingBottom: insets.bottom + 16 }}>
          <Skeleton className="my-2.5 h-1 w-10 self-center rounded-full" />
          <View className="flex-row items-center gap-3">
            <Skeleton className="h-11 w-16 rounded-full" />
            <View className="flex-1"><Metrics /></View>
          </View>
          <Skeleton className="my-6 h-2 rounded-full" />
          <Skeleton className="my-4 h-3 w-3/4 rounded" />
          <Skeleton className="mt-3 h-[52px] rounded-full" />
        </View>
      </View>
    </View>
  )
}

export function DetailSkeleton({ kind, onBack }: { kind: "activity" | "route", onBack?: () => void }) {
  const { colors } = useTheme()
  const insets = useSafeAreaInsets()
  const activity = kind === "activity"
  return (
    <View className="flex-1 bg-page">
      <Loading label={`Loading ${kind}`} fill>
        {activity ? (
          <View className="flex-1 justify-end bg-surface-muted">
            <ActivitySheet />
          </View>
        ) : <RouteEditor />}
      </Loading>
      {onBack && (
        <Pressable accessibilityRole="button" accessibilityLabel="Go back" onPress={onBack}
          style={{ top: insets.top + 8, left: insets.left + 12 }}
          className="absolute size-11 items-center justify-center rounded-full bg-surface active:opacity-75">
          <Ionicons name={activity ? "arrow-back" : "close"} size={22} color={colors.ink} />
        </Pressable>
      )}
    </View>
  )
}

export function AnalysisSkeleton() {
  return (
    <Loading label="Loading analysis chart">
      <View className="gap-4 pt-5">
        <Skeleton className="h-5 w-2/5 rounded" />
        <Metrics />
        <Skeleton className="h-44 rounded-xl" />
      </View>
    </Loading>
  )
}
