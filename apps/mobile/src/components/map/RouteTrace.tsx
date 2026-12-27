import type { LngLatBounds } from "@maplibre/maplibre-react-native"
import { useMemo, useState } from "react"
import { View } from "react-native"
import Svg, { Circle, Polyline } from "react-native-svg"
import { useTheme } from "@/hooks/useTheme"

// A local, north-up outline for Expo builds without MapLibre.
export default function RouteTrace({ points, bounds, padding }: {
  points: { lat: number, lng: number }[]
  bounds: LngLatBounds
  padding?: { top: number, bottom: number, left: number, right: number }
}) {
  const { colors } = useTheme()
  const [{ width, height }, setSize] = useState({ width: 0, height: 0 })
  const trace = useMemo(() => {
    const [west, south, east, north] = bounds
    const cx = (west + east) / 2
    const cy = (south + north) / 2
    const longitudeScale = Math.cos(cy * Math.PI / 180)
    const scale = Math.max(0, Math.min(
      (width - 24) / ((east - west) * longitudeScale),
      (height - 24) / (north - south),
    ))
    return points.map(({ lat, lng }) => ({
      x: width / 2 + (lng - cx) * longitudeScale * scale,
      y: height / 2 + (cy - lat) * scale,
    }))
  }, [bounds, height, points, width])
  const start = trace[0]
  const finish = trace[trace.length - 1]

  return (
    <View className="flex-1 bg-activity-page" accessibilityRole="image" accessibilityLabel="Recorded route">
      <View className="absolute inset-0" style={padding} onLayout={({ nativeEvent: { layout } }) => setSize(layout)}>
        <Svg width="100%" height="100%">
          <Polyline points={trace.map(p => `${p.x},${p.y}`).join(" ")} fill="none"
            stroke={colors.accent} strokeWidth={4.5} strokeLinecap="round" strokeLinejoin="round" />
          <Circle cx={start.x} cy={start.y} r={9} fill={colors.success} stroke={colors.surface} strokeWidth={2} />
          <Circle cx={finish.x} cy={finish.y} r={6} fill={colors.ink} stroke={colors.surface} strokeWidth={2} />
        </Svg>
      </View>
    </View>
  )
}
