import { Ionicons } from "@expo/vector-icons"
import { Text, View } from "react-native"
import { useTheme } from "@/hooks/useTheme"

export function pointLabel(index: number, count: number, closed: boolean) {
  if (!index) return closed ? "Start and finish" : "Start"
  return !closed && index === count - 1 ? "Finish" : `Point ${index + 1}`
}

export default function WaypointBadge({ index, count, closed }: {
  index: number, count: number, closed: boolean
}) {
  const { colors } = useTheme()
  const start = index === 0
  const finish = start ? closed : !closed && index === count - 1
  return <View collapsable={false} className="size-11 items-center justify-center">
    <View className={`h-8 flex-row items-center justify-center rounded-full border-2 border-surface ${start && finish ? "w-11" : "w-8"} ${start ? "bg-success-solid" : finish ? "bg-ink" : "bg-accent"}`}>
      {start && <Ionicons name="play" size={15} color={colors.onAccent} />}
      {finish && <Ionicons name="flag" size={15} color={start ? colors.onAccent : colors.inkInverse} />}
      {!start && !finish && <Text className="text-xs font-bold text-on-accent">{index + 1}</Text>}
    </View>
  </View>
}
