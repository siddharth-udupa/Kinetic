import { type DistanceUnit, distanceUnitLabel, metersToDistance } from "@repo/units"
import { useId, useState } from "react"
import { Pressable, useWindowDimensions, View } from "react-native"
import Animated, { useReducedMotion } from "react-native-reanimated"
import Svg, { Circle, Defs, Line, LinearGradient, Path, Stop } from "react-native-svg"
import { FeedText } from "@/components/FeedText"
import { useTheme } from "@/hooks/useTheme"
import { chartCeiling, distanceLabel, monthName, nearestWeek, type ProgressWeek, weekLabel } from "@/lib/progress"

const margin = 10
const height = 130

export function WeekChart({ weeks, index, select, unit }: {
  weeks: ProgressWeek[], index: number, select: (index: number) => void, unit: DistanceUnit
}) {
  const { colors } = useTheme()
  const reduced = useReducedMotion()
  const [width, setWidth] = useState(0)
  const { fontScale } = useWindowDimensions()
  const fillId = useId().replace(/[^a-zA-Z0-9]/g, "")
  const inner = Math.max(1, width - margin * 2)
  const values = weeks.map(week => metersToDistance(week.distance, unit))
  const max = chartCeiling(Math.max(...values))
  const points = values.map((value, i) => ({
    x: margin + inner * i / (values.length - 1),
    y: margin + height * (1 - value / max),
  }))
  const line = points.map(({ x, y }, i) => `${i ? "L" : "M"}${x},${y}`).join(" ")
  const selected = points[index]
  const labelWidth = Math.min(52, 34 * fontScale)
  const months = weeks.flatMap((week, i) => {
    const month = monthName(week.monday)
    if (i && month === monthName(weeks[i - 1].monday)) return []
    // Hide a short leading month if two labels would collide.
    if (!i && month !== monthName(weeks[1].monday) && inner / 11 < labelWidth) return []
    return [{ month, left: Math.max(0, Math.min(width - labelWidth, points[i].x - labelWidth / 2)) }]
  })

  return (
    <View className="flex-row items-start gap-2">
      <Pressable
        onLayout={event => setWidth(event.nativeEvent.layout.width)}
        onPress={event => select(nearestWeek(event.nativeEvent.locationX - margin, inner))}
        accessibilityRole="adjustable" accessibilityLabel="Weekly distance"
        accessibilityValue={{ min: 1, max: 12, now: index + 1,
          text: `${weekLabel(weeks[index].monday)}, ${distanceLabel(weeks[index].distance, unit)}` }}
        accessibilityActions={[{ name: "increment" }, { name: "decrement" }]}
        onAccessibilityAction={({ nativeEvent }) => select(Math.min(11, Math.max(0, index + (nativeEvent.actionName === "increment" ? 1 : -1))))}
        className="flex-1">
        <View pointerEvents="none" style={{ height: height + 2 * margin + 25 }}>
          {width > 0 && (
            <>
              {/* Only the guide travels. Keep the dot on a measured week. */}
              <Animated.View style={{
                position: "absolute", left: -0.75, top: 0, height: height + margin, width: 1.5,
                backgroundColor: colors.inkSecondary, transform: [{ translateX: selected.x }],
                transitionProperty: "transform", transitionTimingFunction: "ease-out", transitionDuration: reduced ? 0 : 160,
              }} />
              <Svg height={height + 2 * margin} width={width}>
                <Defs>
                  <LinearGradient id={fillId} x1="0" y1="0" x2="0" y2="1">
                    <Stop offset="0" stopColor={colors.chartLine} stopOpacity={0.28} />
                    <Stop offset="1" stopColor={colors.chartLine} stopOpacity={0.03} />
                  </LinearGradient>
                </Defs>
                {[0, 0.5, 1].map(fraction => (
                  <Line key={fraction} x1={margin} x2={margin + inner}
                    y1={margin + fraction * height} y2={margin + fraction * height}
                    stroke={colors.chartGrid} strokeWidth={1} />
                ))}
                <Path d={`${line} L${margin + inner},${margin + height} L${margin},${margin + height} Z`}
                  fill={`url(#${fillId})`} />
                <Path d={line} fill="none" stroke={colors.chartLine} strokeLinejoin="round" strokeWidth={2.4} />
                {points.map(({ x, y }, i) => <Circle key={weeks[i].monday} cx={x} cy={y} r={3.3}
                  stroke={colors.chartLine} strokeWidth={1.8} fill={colors.surface} />)}
                <Circle cx={selected.x} cy={selected.y} r={9} fill={colors.chartFill} />
                <Circle cx={selected.x} cy={selected.y} r={5.5} stroke={colors.surface} strokeWidth={2} fill={colors.chartLine} />
              </Svg>
              {months.map(({ month, left }) => (
                <FeedText key={month} weight="500" maxFontSizeMultiplier={1.45} className="text-center text-xs text-ink-muted"
                  style={{ position: "absolute", left, width: labelWidth, top: height + 2 * margin + 3 }}>{month}</FeedText>
              ))}
            </>
          )}
        </View>
      </Pressable>
      <View accessible={false} className="items-end justify-between" style={{ height: height + margin * 2 }}>
        {[max, max / 2, 0].map(value => <FeedText key={value} maxFontSizeMultiplier={1.45}
          className="text-xs leading-5 text-ink-muted">{value} {distanceUnitLabel(unit)}</FeedText>)}
      </View>
    </View>
  )
}
