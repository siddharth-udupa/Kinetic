import { Ionicons } from "@expo/vector-icons"
import type { PathDraft, PathResult } from "@repo/validation"
import { Pressable, Text, View } from "react-native"
import { useTheme } from "@/hooks/useTheme"

// Each segment occupies its share of the route distance. A return leg ends
// at the first pin, even though it has its own length in the preview.
export default function LegStrip({ result, draft, onPress }: {
  result: PathResult
  draft: PathDraft
  onPress: () => void
}) {
  const { colors } = useTheme()
  return <Pressable accessibilityRole="button" onPress={onPress} accessibilityLabel="View waypoint distances"
    className="min-h-14 justify-center gap-1.5 active:opacity-75">
    <View className="flex-row items-center">
      <View className="size-4 items-center justify-center rounded-full bg-success-solid">
        <Ionicons name="play" size={10} color={colors.onAccent} />
      </View>
      {result.legs.map((leg, i) => (
        <View key={draft.points[i].id ?? i} style={{ flex: leg.distance }} className="h-1 justify-center bg-accent">
          {i < result.legs.length - 1 && (
            <View className="absolute -right-1.5 size-3 rounded-full border-2 border-accent bg-surface" />
          )}
        </View>
      ))}
      <View className="size-4 items-center justify-center rounded-full bg-ink">
        <Ionicons name="flag" size={10} color={colors.inkInverse} />
      </View>
    </View>
    <View className="flex-row justify-between">
      <Text className="text-xs font-medium text-ink-secondary">Start</Text>
      <Text className="text-xs font-medium text-ink-secondary">
        {result.legs.length === 1 ? "1 leg" : `${result.legs.length} legs`}
      </Text>
      <Text className="text-xs font-medium text-ink-secondary">{draft.closed ? "Back to start" : "Finish"}</Text>
    </View>
  </Pressable>
}
