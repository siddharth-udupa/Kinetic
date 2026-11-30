import { View, Text, TouchableOpacity } from "react-native"
import { Ionicons, MaterialCommunityIcons } from "@expo/vector-icons"
import type { ActivityTypes } from "@repo/types"
import { useTheme } from "@/hooks/useTheme"

export type BottomControlPanelProps = {
  status: "idle" | "recording" | "paused" | "finished"
  activityType: ActivityTypes
  selectedRoute: string | null
  bottomInset: number
  onOpenActivityModal: () => void
  onStartRecording: () => void
  onPauseRecording: () => void
  onResumeRecording: () => void
  onFinishRecording: () => void
  onOpenRouteModal: () => void
}

const ACTIVITY_LABELS: Record<string, string> = {
  ride: "Ride",
  walk: "Walk",
  run: "Run",
}

export default function BottomControlPanel({
  status,
  activityType,
  selectedRoute,
  bottomInset,
  onOpenActivityModal,
  onStartRecording,
  onPauseRecording,
  onResumeRecording,
  onFinishRecording,
  onOpenRouteModal,
}: BottomControlPanelProps) {
  const { colors } = useTheme()

  const activityLabel = ACTIVITY_LABELS[activityType] ?? "Run"

  const activityIcon =
    activityType === "ride" ? (
      <Ionicons name="bicycle" size={26} color={colors.accent} />
    ) : activityType === "walk" ? (
      <Ionicons name="walk" size={26} color={colors.accent} />
    ) : (
      <MaterialCommunityIcons name="run" size={28} color={colors.accent} />
    )

  return (
    <View
      style={{
        paddingBottom: Math.max(bottomInset + 14, 24),
        paddingTop: 20,
        backgroundColor: colors.surface,
        borderTopLeftRadius: 16,
        borderTopRightRadius: 16,
      }}
      className="w-full px-5 pt-4"
    >
      {/* Top border follows the sheet's corner radius instead of a straight
          `border-t`, so the rounded corners stay crisp. */}
      <View
        pointerEvents="none"
        style={{
          position: "absolute",
          top: 0,
          left: 0,
          right: 0,
          bottom: 0,
          borderTopLeftRadius: 16,
          borderTopRightRadius: 16,
          borderTopWidth: 1,
          borderColor: colors.line,
        }}
      />
      {status === "idle" && (
        <View className="flex-row items-center justify-between">
          <TouchableOpacity
            onPress={onOpenActivityModal}
            activeOpacity={0.75}
            accessibilityRole="button"
            accessibilityLabel={`Change activity type, currently ${activityLabel}`}
            className="w-20 items-center"
          >
            <View className="relative h-14 w-14 items-center justify-center rounded-2xl bg-accent-soft">
              {activityIcon}
              <View className="absolute -right-1 -top-1 h-5 w-5 items-center justify-center rounded-full border-2 border-surface bg-accent">
                <Ionicons name="checkmark" size={11} color={colors.onAccent} />
              </View>
            </View>
            <Text className="mt-1.5 text-[11px] font-semibold text-ink">{activityLabel}</Text>
          </TouchableOpacity>

          <TouchableOpacity
            onPress={onStartRecording}
            activeOpacity={0.85}
            accessibilityRole="button"
            accessibilityLabel={`Start ${activityLabel.toLowerCase()}`}
            className="h-20 w-20 items-center justify-center rounded-full active:scale-95"
            style={{
              backgroundColor: colors.accent,
              shadowColor: colors.accent,
              shadowOffset: { width: 0, height: 8 },
              shadowOpacity: 0.28,
              shadowRadius: 16,
              elevation: 8,
            }}
          >
            <Ionicons name="play" size={40} color={colors.onAccent} style={{ marginLeft: 3 }} />
          </TouchableOpacity>

          <TouchableOpacity
            onPress={onOpenRouteModal}
            activeOpacity={0.75}
            accessibilityRole="button"
            accessibilityLabel={selectedRoute ? "Change route" : "Add a route"}
            className="w-20 items-center"
          >
            <View className="h-14 w-14 items-center justify-center rounded-2xl bg-surface-muted">
              <Ionicons
                name="git-network-outline"
                size={24}
                color={selectedRoute ? colors.accent : colors.inkSecondary}
              />
            </View>
            <Text className="mt-1.5 text-[11px] font-semibold text-ink">
              {selectedRoute ? "Route ready" : "Route"}
            </Text>
          </TouchableOpacity>
        </View>
      )}

      {status === "recording" && (
        <TouchableOpacity
          onPress={onPauseRecording}
          activeOpacity={0.8}
          accessibilityRole="button"
          accessibilityLabel="Pause recording"
          className="h-16 w-full flex-row items-center justify-center rounded-2xl bg-accent active:opacity-80"
          style={{
            shadowColor: colors.accent,
            shadowOffset: { width: 0, height: 6 },
            shadowOpacity: 0.28,
            shadowRadius: 14,
            elevation: 6,
          }}
        >
          <Ionicons name="pause" size={24} color={colors.onAccent} />
          <Text className="ml-3 text-[15px] font-bold uppercase tracking-[1.4px] text-on-accent">
            Pause
          </Text>
        </TouchableOpacity>
      )}

      {(status === "paused" || status === "finished") && (
        <View className="flex-row gap-3">
          <TouchableOpacity
            onPress={onResumeRecording}
            activeOpacity={0.8}
            accessibilityRole="button"
            accessibilityLabel="Resume recording"
            className="h-16 flex-1 flex-row items-center justify-center rounded-2xl bg-success-solid active:opacity-80"
            style={{
              shadowColor: colors.successSolid,
              shadowOffset: { width: 0, height: 6 },
              shadowOpacity: 0.28,
              shadowRadius: 14,
              elevation: 6,
            }}
          >
            <Ionicons name="play" size={22} color={colors.onAccent} />
            <Text className="ml-2 text-[14px] font-bold uppercase tracking-[1.2px] text-on-accent">
              Resume
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            onPress={onFinishRecording}
            activeOpacity={0.8}
            accessibilityRole="button"
            accessibilityLabel="Finish recording"
            className="h-16 flex-1 flex-row items-center justify-center rounded-2xl bg-danger-solid active:opacity-80"
            style={{
              shadowColor: colors.dangerSolid,
              shadowOffset: { width: 0, height: 6 },
              shadowOpacity: 0.28,
              shadowRadius: 14,
              elevation: 6,
            }}
          >
            <Ionicons name="stop" size={20} color={colors.onAccent} />
            <Text className="ml-2 text-[14px] font-bold uppercase tracking-[1.2px] text-on-accent">
              Finish
            </Text>
          </TouchableOpacity>
        </View>
      )}
    </View>
  )
}
