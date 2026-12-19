import { View, Text } from "react-native"
import Svg, { Path } from "react-native-svg"
import { useTheme } from "@/hooks/useTheme"

export function pointLabel(index: number, count: number, closed: boolean) {
  if (!index) return closed ? "Start and finish" : "Start"
  return !closed && index === count - 1 ? "Finish" : `Point ${index + 1}`
}

// MapLibre snapshots the view on Android. Use fixed bounds and vector symbols
// so the first frame doesn't depend on the icon font loading.
export default function WaypointBadge({ index, count, closed, onLayout }: {
  index: number, count: number, closed: boolean, onLayout?: () => void
}) {
  const { colors } = useTheme()
  const start = index === 0
  const finish = start ? closed : !closed && index === count - 1
  return <View onLayout={onLayout} collapsable={false} style={{ width: 44, height: 44, alignItems: "center", justifyContent: "center" }}>
    <View style={{
      width: start && finish ? 44 : 32, height: 32, borderRadius: 16, borderWidth: 2,
      borderColor: colors.surface, flexDirection: "row", alignItems: "center", justifyContent: "center",
      backgroundColor: start ? colors.successSolid : finish ? colors.ink : colors.accent,
    }}>
      {start && <Svg width={16} height={16} viewBox="0 0 16 16">
        <Path fill={colors.onAccent} d="M4 2.4Q4 1 5.2 1.7L14 7.2Q15.2 8 14 8.8L5.2 14.3Q4 15 4 13.6Z" />
      </Svg>}
      {finish && <Svg width={16} height={16} viewBox="0 0 16 16">
        <Path fill={start ? colors.onAccent : colors.inkInverse} d="M2 1H4V2C7 0 10 4 14 2V10C10 12 7 8 4 10V15H2Z" />
      </Svg>}
      {!start && !finish && <Text allowFontScaling={false} style={{
        includeFontPadding: false, lineHeight: 18, fontSize: 13, fontWeight: "700", color: colors.onAccent,
      }}>{index + 1}</Text>}
    </View>
  </View>
}
