import { Geist_500Medium } from "@expo-google-fonts/geist/500Medium"
import type { ColorTokens } from "@repo/shared"
import type { DistanceUnit, ElevationUnit } from "@repo/units"
import { Circle, Line as SkiaLine, LinearGradient, useFont, vec } from "@shopify/react-native-skia"
import { useMemo } from "react"
import { Platform, TextInput, View, type ViewProps, useWindowDimensions } from "react-native"
import { Gesture } from "react-native-gesture-handler"
import Animated, { type DerivedValue, useAnimatedProps, useDerivedValue, useSharedValue } from "react-native-reanimated"
import { Area, type CartesianActionsHandle, CartesianChart, Line, type PointsArray, useChartPressState } from "victory-native"
import { FeedText } from "@/components/FeedText"
import { Loading, Skeleton } from "@/components/ui/loading/Skeleton"
import { useTheme } from "@/hooks/useTheme"
import { type ChartPoint, formatGrade, profileDistance } from "./chartMath"

const AnimatedTextInput = Animated.createAnimatedComponent(TextInput)

export type ActivityChartsClientProps = {
  data: ChartPoint[]
  distanceUnit: DistanceUnit
  elevationUnit: ElevationUnit
}

export default function ActivityChart({ data, distanceUnit, elevationUnit }: ActivityChartsClientProps) {
  const { colors } = useTheme()
  const { width } = useWindowDimensions()
  const font = useFont(Geist_500Medium, 11)
  const { state } = useChartPressState({ x: 0, y: { altitude: 0 } })
  const actions = useSharedValue<CartesianActionsHandle<typeof state> | null>(null)
  const first = data[0].meters
  const last = data[data.length - 1].meters
  const unit = elevationUnit === "feet" ? "ft" : "m"
  const { peak, labels, ticks } = useMemo(() => {
    const peak = data.reduce((high, point, i) => point.altitude > data[high].altitude ? i : high, 0)
    const low = Math.min(...data.map(point => point.altitude))
    const high = data[peak].altitude
    const middle = Math.round((high + low) / 2)
    // A flat track still needs a nonzero range and distinct axis labels.
    const step = Math.max(1, Math.ceil((high - low) * 0.6))
    const labels = data.map(point => ({
      distance: profileDistance(point.meters, last, distanceUnit),
      elevation: `${point.altitude} ${unit}`,
      grade: formatGrade(point.grade),
    }))
    return { peak, labels, ticks: [middle - step, middle, middle + step] }
  }, [data, distanceUnit, last, unit])

  // Start at the high point, then retain the selected fix after finger-up.
  // Victory already found the nearest point. All three values share its index.
  const selected = useDerivedValue(() => state.matchedIndex.value < 0 ? peak : state.matchedIndex.value)
  const tap = Gesture.Tap().maxDistance(8).onEnd((event, success) => {
    if (success) actions.value?.handleTouch(state, event.x, event.y)
  })
  const readout = useAnimatedProps<ViewProps>(() => {
    const point = labels[selected.value]
    const text = `${point.distance}, elevation ${point.elevation}, grade ${point.grade}`
    return Platform.OS === "web"
      ? { "aria-valuetext": text, "aria-valuenow": selected.value }
      : { accessibilityValue: { text } }
  })
  function moveSelection(delta: number) {
    state.matchedIndex.value = Math.min(data.length - 1, Math.max(0, selected.value + delta))
  }
  const keyboard = Platform.OS === "web" ? {
    tabIndex: 0 as const,
    "aria-valuemin": 0,
    "aria-valuemax": data.length - 1,
    onKeyDown(event: { key: string, preventDefault(): void }) {
      if (event.key === "ArrowLeft" || event.key === "ArrowRight") {
        event.preventDefault()
        moveSelection(event.key === "ArrowRight" ? 1 : -1)
      }
    },
  } : {}
  const divisions = last - first < 2 ? 1 : width >= 520 ? 4 : 2
  const distances = Array.from({ length: divisions + 1 }, (_, i) => first + (last - first) * i / divisions)
  const fontSize = width < 360 ? 15 : 18

  return (
    <Animated.View style={{ flexGrow: 1 }} accessible accessibilityRole="adjustable"
      accessibilityLabel="Elevation by distance"
      animatedProps={readout}
      {...keyboard}
      accessibilityActions={[{ name: "increment" }, { name: "decrement" }]}
      onAccessibilityAction={({ nativeEvent }) => moveSelection(nativeEvent.actionName === "increment" ? 1 : -1)}>
      <View className="mb-3 mt-3 flex-row">
        <Reading label="Distance" values={labels} field="distance" selected={selected} initial={peak} size={fontSize} />
        <Reading label="Elevation" values={labels} field="elevation" selected={selected} initial={peak} size={fontSize} />
        <Reading label="Grade" values={labels} field="grade" selected={selected} initial={peak} size={fontSize} />
      </View>
      <View style={{ flexGrow: 0.85, minHeight: 132, maxHeight: 280 }}>
        {/* Victory sizes both axes from the font. Wait for the final bounds
            before placing the marker so it lands on the trace at first paint. */}
        {font ? <CartesianChart
          data={data}
          xKey="meters"
          yKeys={["altitude"]}
          chartPressState={state}
          actionsRef={actions}
          customGestures={Gesture.Race(tap)}
          chartPressConfig={{ pan: { activeOffsetX: [-5, 5], failOffsetY: [-7, 7] } }}
          gestureHandlerConfig={{ touchAction: "pan-y" }}
          padding={{ left: 1, right: 9, top: 10, bottom: 2 }}
          domainPadding={{ top: 6, bottom: 6 }}
          xAxis={{
            font, tickValues: distances, tickCount: distances.length,
            labelOffset: 7, labelColor: colors.activityInkSecondary, lineWidth: 0,
            formatXLabel: value => profileDistance(value, last, distanceUnit),
          }}
          yAxis={[{
            font, tickValues: ticks, tickCount: ticks.length,
            labelOffset: 8, labelColor: colors.activityInkSecondary, lineColor: colors.chartGrid,
            formatYLabel: value => `${value} ${unit}`,
          }]}
          renderOutside={({ points, chartBounds }) => (
            <Marker points={points.altitude} selected={selected} bottom={chartBounds.bottom} colors={colors} />
          )}
        >
          {({ points, chartBounds }) => (
            <>
              <Area points={points.altitude} y0={chartBounds.bottom} curveType="monotoneX">
                <LinearGradient start={vec(0, chartBounds.top)} end={vec(0, chartBounds.bottom)}
                  colors={[colors.chartFill, colors.accentSoft]} />
              </Area>
              <Line points={points.altitude} color={colors.chartLine} strokeWidth={2.5}
                strokeJoin="round" curveType="monotoneX" />
            </>
          )}
        </CartesianChart> : (
          <Loading fill label="Loading elevation profile">
            <Skeleton className="flex-1 rounded-xl" />
          </Loading>
        )}
      </View>
    </Animated.View>
  )
}

type Sample = { distance: string, elevation: string, grade: string }

function Reading({ label, values, field, selected, initial, size }: {
  label: string
  values: Sample[]
  field: keyof Sample
  selected: DerivedValue<number>
  initial: number
  size: number
}) {
  const { colors } = useTheme()
  const props = useAnimatedProps(() => {
    const text = values[selected.value][field]
    return { text, defaultValue: text }
  })
  return (
    <View className={field === "distance" ? "flex-[1.2]" : "flex-1"}>
      <FeedText weight="500" numberOfLines={1} adjustsFontSizeToFit
        className="text-xs leading-5 text-activity-ink-secondary">{label}</FeedText>
      <AnimatedTextInput animatedProps={props} defaultValue={values[initial][field]}
        editable={false} pointerEvents="none" underlineColorAndroid="transparent"
        maxFontSizeMultiplier={1.15}
        style={{
          color: field === "elevation" ? colors.accentText : colors.activityInk,
          padding: 0, fontSize: size, fontWeight: "700", fontVariant: ["tabular-nums"],
        }} />
    </View>
  )
}

function Marker({ points, selected, bottom, colors }: {
  points: PointsArray
  selected: DerivedValue<number>
  bottom: number
  colors: ColorTokens
}) {
  const x = useDerivedValue(() => points[selected.value].x)
  const y = useDerivedValue(() => points[selected.value].y ?? bottom)
  const start = useDerivedValue(() => ({ x: x.value, y: y.value }))
  const end = useDerivedValue(() => ({ x: x.value, y: bottom }))

  return (
    <>
      <SkiaLine p1={start} p2={end} color={colors.chartLine} strokeWidth={1.5} />
      <Circle cx={x} cy={y} r={8} color={colors.activityPanel} />
      <Circle cx={x} cy={y} r={5.5} color={colors.chartLine} />
    </>
  )
}
