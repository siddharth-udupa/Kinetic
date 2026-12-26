import type { DistanceUnit, ElevationUnit } from "@repo/units"
import { useMemo } from "react"
import { View } from "react-native"
import { FeedText } from "@/components/FeedText"
import { ActivityChart, buildChartData } from "@/components/charts"

export type ActivityAnalysisTabProps = {
  distanceData: number[]
  altitudeData: number[]
  distanceUnit?: DistanceUnit
  elevationUnit?: ElevationUnit
}

export default function ActivityAnalysisTab({
  distanceData,
  altitudeData,
  distanceUnit = "metric",
  elevationUnit = "meters",
}: ActivityAnalysisTabProps) {
  const points = useMemo(() => buildChartData(distanceData, altitudeData, elevationUnit),
    [distanceData, altitudeData, elevationUnit])

  return (
    <View className="grow pt-4">
      <View className="flex-row flex-wrap items-baseline justify-between gap-x-2">
        <FeedText accessibilityRole="header" weight="700" className="text-lg tracking-[-0.35px] text-activity-ink">
          Elevation profile
        </FeedText>
        {points.length > 0 && (
          <FeedText className="text-xs text-activity-ink-secondary">Tap or drag to inspect</FeedText>
        )}
      </View>
      {points.length ? (
        <ActivityChart data={points} distanceUnit={distanceUnit} elevationUnit={elevationUnit} />
      ) : (
        <FeedText className="mt-2 text-sm leading-5 text-activity-ink-secondary">
          There isn’t enough movement to plot elevation by distance.
        </FeedText>
      )}
    </View>
  )
}
