import { useSegments } from "expo-router"
import type { ReactElement } from "react"
import { View } from "react-native"
import { SafeAreaView } from "react-native-safe-area-context"
import { useTheme } from "@/hooks/useTheme"
import { DashboardSkeleton } from "./FeedSkeleton"
import { DetailSkeleton, RoutesSkeleton } from "./MapSkeletons"
import { RecorderControlsSkeleton, ReviewSkeleton } from "./RecordingSkeletons"
import { Loading, Profile, Skeleton } from "./Skeleton"

function SettingsSkeleton({ section }: { section?: string }) {
  const rows = section === "units" ? ["distance", "elevation", "pace", "speed", "weight"]
    : section ? [section] : ["account", "appearance", "units"]

  return (
    <Loading label="Loading settings" fill>
      <View className="gap-5 p-5">
        {section && <Skeleton className="h-4 w-4/5 rounded" />}
        {section === "account" && (
          <View className="rounded-2xl bg-surface p-5"><Profile /></View>
        )}
        {section && <Skeleton className="h-5 w-28 rounded" />}
        {section === "appearance" && (
          <View className="flex-row gap-3">
            {["system", "light", "dark"].map(theme => (
              <Skeleton key={theme} className="h-36 flex-1 rounded-2xl" />
            ))}
          </View>
        )}
        <View className="rounded-2xl border border-line bg-surface px-4">
          {rows.map(row => (
            <View key={row} className="h-16 flex-row items-center gap-3">
              <Skeleton className="size-6 rounded" />
              <Skeleton className="h-4 w-1/3 rounded" />
              <Skeleton className="ml-auto h-5 w-1/4 rounded" />
            </View>
          ))}
        </View>
        <Skeleton className="h-3 w-3/4 rounded" />
      </View>
    </Loading>
  )
}

function ManualSkeleton() {
  return (
    <Loading label="Loading activity form" fill>
      <View className="gap-4 px-4 pt-6">
        {["distance", "elevation", "details"].map(section => (
          <View key={section} className="gap-4">
            <Skeleton className="h-6 w-2/5 rounded" />
            <View className="gap-4 rounded-2xl bg-surface p-4">
              <Skeleton className="h-4 w-20 rounded" />
              <Skeleton className="h-11 rounded-xl" />
              <View className="flex-row gap-2">
                <Skeleton className="h-11 flex-1 rounded-xl" />
                <Skeleton className="h-11 flex-1 rounded-xl" />
              </View>
            </View>
          </View>
        ))}
      </View>
    </Loading>
  )
}

export function OnboardingSkeleton() {
  const { colors } = useTheme()
  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.page }}>
      <Loading label="Loading onboarding" fill>
        <View className="flex-1 justify-between p-6">
          <Skeleton className="h-1.5 rounded-full" />
          <View className="gap-5">
            <Skeleton className="size-14 rounded-2xl" />
            <Skeleton className="h-8 w-2/3 rounded" />
            <Skeleton className="mb-3 h-4 w-4/5 rounded" />
            <Profile />
            <Profile />
            <Profile />
          </View>
          <Skeleton className="h-14 rounded-xl" />
        </View>
      </Loading>
    </SafeAreaView>
  )
}

// A deep link can be waiting for the session before its screen can mount.
export default function ScreenSkeleton() {
  const [, screen, section] = useSegments()
  const { colors } = useTheme()
  let content: ReactElement
  switch (screen) {
    case "activities":
      return <DetailSkeleton kind="activity" />
    case "routes":
      if (section === "[id]") return <DetailSkeleton kind="route" />
      content = <View className="flex-1 overflow-hidden p-4"><RoutesSkeleton /></View>
      break
    case "recorder":
      if (section === "recorder") {
        return <View className="flex-1 justify-end bg-surface-muted"><RecorderControlsSkeleton /></View>
      }
      content = <ReviewSkeleton />
      break
    case "settings":
      content = <SettingsSkeleton section={section} />
      break
    case "upload":
      content = <ManualSkeleton />
      break
    default:
      return <DashboardSkeleton />
  }

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.page }}>
      <View className="h-16 flex-row items-center gap-3 border-b border-line bg-surface px-4">
        <Skeleton className="size-11 rounded-full" />
        <Skeleton className="h-6 w-2/5 rounded" />
        {screen === "routes" && <Skeleton className="ml-auto h-11 w-20 rounded-full" />}
      </View>
      {content}
    </SafeAreaView>
  )
}
