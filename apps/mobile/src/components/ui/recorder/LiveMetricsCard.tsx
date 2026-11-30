import { useRef } from "react"
import { Pressable, View, Text } from "react-native"
import GpsHeaderBanner from "./GpsHeaderBanner"
import type { MetricsBarRect } from "./FullScreenMetrics"
import type { LocationStatus } from "@/hooks/useActivityRecorder"

export type LiveMetricsCardProps = {
  timeValue: string
  secondaryValue: string
  secondaryLabel: string
  distanceValue: string
  distanceUnit: string
  status: "idle" | "recording" | "paused" | "finished"
  locationStatus?: LocationStatus
  isBackgroundActive: boolean
  onExpand?: (rect: MetricsBarRect | null) => void
  onRequestPermissions?: () => void
}

type MetricCellProps = {
  value: string
  label: string
}

function MetricCell({ value, label }: MetricCellProps) {
  return (
    <View className="flex-1 items-center px-1">
      <Text
        numberOfLines={1}
        adjustsFontSizeToFit
        minimumFontScale={0.68}
        className="text-ink text-[25px] font-black tracking-tight"
        style={{ fontVariant: ["tabular-nums"] }}
      >
        {value}
      </Text>
      <Text
        numberOfLines={1}
        className="mt-1 text-[10px] font-bold uppercase tracking-[0.8px] text-ink-muted"
      >
        {label}
      </Text>
    </View>
  )
}

export default function LiveMetricsCard({
  timeValue,
  secondaryValue,
  secondaryLabel,
  distanceValue,
  distanceUnit,
  status,
  locationStatus,
  isBackgroundActive,
  onExpand,
  onRequestPermissions,
}: LiveMetricsCardProps) {
  const canExpand = !!onExpand && (status === "recording" || status === "paused")
  const needsPermission =
    !!onRequestPermissions &&
    (locationStatus === "denied" || locationStatus === "disabled")

  const cardRef = useRef<View | null>(null)

  const handlePress = () => {
    if (canExpand) {
      const node = cardRef.current
      if (!node) {
        onExpand?.(null)
        return
      }
      // Measured at tap time so the expansion starts exactly over the bar.
      node.measureInWindow((x, y, width, height) => {
        onExpand?.({ x, y, width, height })
      })
      return
    }

    if (needsPermission) onRequestPermissions?.()
  }

  const isPressable = canExpand || needsPermission

  return (
    <Pressable
      onPress={handlePress}
      disabled={!isPressable}
      accessibilityRole={isPressable ? "button" : undefined}
      accessibilityLabel={
        canExpand
          ? "Live stats. Expand to full screen"
          : needsPermission
            ? "Location problem. Tap to grant access"
            : undefined
      }
      className="mx-4 mb-3 active:opacity-90"
    >
      <View
        ref={cardRef}
        className="overflow-hidden rounded-3xl border border-line bg-surface shadow-card"
      >
        <GpsHeaderBanner
          status={status}
          locationStatus={locationStatus}
          isBackgroundActive={isBackgroundActive}
          canExpand={canExpand}
        />

        <View className="h-px bg-line-muted" />

        <View className="flex-row items-center px-2 py-3.5">
          <MetricCell value={timeValue} label="Time" />

          <View className="h-9 w-px bg-line-muted" />

          <MetricCell value={secondaryValue} label={secondaryLabel} />

          <View className="h-9 w-px bg-line-muted" />

          <MetricCell value={distanceValue} label={`Distance (${distanceUnit})`} />
        </View>
      </View>
    </Pressable>
  )
}
