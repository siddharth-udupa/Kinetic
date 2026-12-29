import type { SegmentTrack } from "@repo/types"
import { View } from "react-native"
import Svg, { Circle, Polyline } from "react-native-svg"
import { useTheme } from "@/hooks/useTheme"

type Trace = SegmentTrack["trace"]

export function SegmentTrace({ trace, highlight, compact = false }: {
  trace: Trace, highlight?: Trace, compact?: boolean
}) {
  const { colors } = useTheme()
  const width = compact ? 60 : 300
  const height = compact ? 60 : 144
  const margin = compact ? 8 : 14
  const xs = trace.map(point => point[0])
  const ys = trace.map(point => point[1])
  const left = Math.min(...xs), right = Math.max(...xs)
  const top = Math.min(...ys), bottom = Math.max(...ys)
  const scale = Math.min((width - margin * 2) / Math.max(1, right - left), (height - margin * 2) / Math.max(1, bottom - top))
  const fit = (points: Trace) => points.map(([x, y]) => ({
    x: width / 2 + (x - (left + right) / 2) * scale, y: height / 2 + (y - (top + bottom) / 2) * scale,
  }))
  const selected = fit(highlight ?? trace)
  const start = selected[0], finish = selected[selected.length - 1]
  const line = (points: typeof selected) => points.map(p => `${p.x},${p.y}`).join(" ")
  return (
    <View aria-hidden className={compact ? "size-[60px] rounded-xl bg-surface-muted" : "h-36 rounded-2xl bg-surface-muted"}>
      <Svg viewBox={`0 0 ${width} ${height}`} width="100%" height="100%">
        {highlight && <Polyline points={line(fit(trace))} fill="none" stroke={colors.lineStrong}
          strokeWidth={3} strokeLinecap="round" strokeLinejoin="round" />}
        <Polyline points={line(selected)} fill="none" stroke={colors.accent} strokeWidth={compact ? 2.5 : 4}
          strokeLinecap="round" strokeLinejoin="round" />
        {!compact && <>
          <Circle cx={start.x} cy={start.y} r={7} fill={colors.surface} stroke={colors.accent} strokeWidth={3} />
          <Circle cx={finish.x} cy={finish.y} r={5} fill={colors.ink} stroke={colors.surface} strokeWidth={1.5} />
        </>}
      </Svg>
    </View>
  )
}
