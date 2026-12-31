import { Ionicons } from "@expo/vector-icons"
import type { ActivityDetailsType } from "@repo/types"
import React from "react"
import { Platform, View } from "react-native"
import { FeedText } from "@/components/FeedText"
import { Segments } from "@/components/profile/Segments"
import { AnalysisSkeleton } from "@/components/ui/loading/MapSkeletons"
import { useTheme } from "@/hooks/useTheme"
import type { TabType } from "./TabNavigation"
import { BestEffortsTab } from "./BestEffortsTab"

const ActivityAnalysisTab = React.lazy(async () => {
  // CanvasKit must be ready before Victory imports Skia on web.
  if (Platform.OS === "web") {
    const { LoadSkiaWeb } = await import("@shopify/react-native-skia/lib/module/web")
    await LoadSkiaWeb({ locateFile: () => require("canvaskit-wasm/bin/full/canvaskit.wasm") })
  }
  return import("./AnalysisTab")
})

export type ActivityTabViewsProps = {
  activeTab: Exclude<TabType, "overview">
  data: ActivityDetailsType
  userId: string
}

function EmptyTab({ icon, title, message }: {
  icon: keyof typeof Ionicons.glyphMap
  title: string
  message: string
}) {
  const { colors } = useTheme()
  return (
    <View className="items-center gap-2 px-3 py-10">
      <Ionicons name={icon} size={28} color={colors.activityInkSecondary} />
      <FeedText weight="700" className="text-center text-lg text-activity-ink">{title}</FeedText>
      <FeedText className="max-w-[300px] text-center text-sm leading-5 text-activity-ink-secondary">
        {message}
      </FeedText>
    </View>
  )
}

class ChartErrorBoundary extends React.Component<{ children: React.ReactNode }> {
  state = { hasError: false }

  static getDerivedStateFromError() {
    return { hasError: true }
  }

  render() {
    return this.state.hasError ? (
      <EmptyTab icon="alert-circle-outline" title="Chart unavailable"
        message="Your stats are still available in Overview." />
    ) : this.props.children
  }
}

export default function ActivityTabViews({ activeTab, data, userId }: ActivityTabViewsProps) {
  const preferences = data.user.preferences
  if (activeTab === "segments") {
    return data.hasSegmentTrack
      ? <Segments activityId={data.activityId} unit={preferences?.distanceUnit ?? "metric"} />
      : <EmptyTab icon="git-commit-outline" title="No continuous GPS section"
        message="Record or import a workout with at least 200 m of continuous, timed GPS. Older saves and manual activities don’t have the samples needed for segments." />
  }

  if (activeTab === "best_efforts") {
    return <BestEffortsTab data={data} userId={userId} />
  }

  const stream = data.streams?.[0]
  if ((stream?.distanceData?.length ?? 0) < 2 || (stream?.altitudeData?.length ?? 0) < 2) {
    return <EmptyTab icon="analytics-outline" title="No elevation profile"
      message="This activity doesn’t have enough distance and elevation samples to draw a chart." />
  }

  return (
    <ChartErrorBoundary>
      <React.Suspense fallback={<AnalysisSkeleton />}>
        <ActivityAnalysisTab
          distanceData={stream.distanceData}
          altitudeData={stream.altitudeData}
          distanceUnit={preferences?.distanceUnit}
          elevationUnit={preferences?.elevationUnit}
        />
      </React.Suspense>
    </ChartErrorBoundary>
  )
}
