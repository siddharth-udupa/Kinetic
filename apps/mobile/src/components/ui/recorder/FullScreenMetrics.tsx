import { memo } from "react"
import { StyleSheet, View } from "react-native"
import { FeedText } from "@/components/FeedText"
import { useTheme } from "@/hooks/useTheme"

export type Metric = { label: string; value: string }
export type LiveMetrics = {
  time: Metric
  motion: Metric
  distance: Metric
  elevation: Metric
  seconds: number
}

export function Reading({ metric, size, prominent = false }: { metric: Metric; size: number; prominent?: boolean }) {
  return (
    <View accessible accessibilityLabel={`${metric.label}, ${metric.value}`} style={styles.reading}>
      <FeedText numberOfLines={1} weight="600" adjustsFontSizeToFit maxFontSizeMultiplier={1.25}
        style={{ fontSize: prominent ? 17 : 13, textAlign: "center" }} className="text-ink-secondary">
        {metric.label}
      </FeedText>
      <FeedText weight="700" numberOfLines={1} adjustsFontSizeToFit allowFontScaling={false}
        className="text-ink" style={{
          fontSize: size, lineHeight: Math.ceil(size * 1.18), letterSpacing: -size * 0.045,
          textAlign: "center", fontVariant: ["tabular-nums"], includeFontPadding: false,
        }}>
        {metric.value}
      </FeedText>
    </View>
  )
}

const ticks = Array.from({ length: 60 }, (_, index) => index)

// A sweep of sixty marks gives the timer a seconds hand without moving the digits.
const MinuteScale = memo(function MinuteScale({ seconds }: { seconds: number }) {
  const { colors } = useTheme()
  return (
    <View aria-hidden className="w-full flex-row items-center justify-between px-3">
      {ticks.map(tick => (
        <View key={tick} style={{
          width: 2, borderRadius: 1, height: tick % 5 === 0 ? 18 : 8,
          backgroundColor: tick < seconds % 60 ? colors.accent : colors.lineStrong,
        }} />
      ))}
    </View>
  )
})

export default function FullScreenMetrics({ metrics, height }: { metrics: LiveMetrics; height: number }) {
  const primarySize = Math.min(110, height * 0.18)
  const secondarySize = Math.min(46, height * 0.09)
  return (
    <View style={{ height, paddingHorizontal: 16 }}>
      <Reading prominent metric={metrics.time} size={Math.min(80, primarySize * 0.8)} />
      {height > 330 && <MinuteScale seconds={metrics.seconds} />}
      <Reading prominent metric={metrics.motion} size={primarySize} />
      <View style={{ flex: 0.8 }} className="flex-row items-center">
        <Reading metric={metrics.distance} size={secondarySize} />
        <View className="h-12 w-px bg-line" />
        <Reading metric={metrics.elevation} size={secondarySize} />
      </View>
    </View>
  )
}

const styles = StyleSheet.create({
  reading: { flex: 1, justifyContent: "center", paddingHorizontal: 4, gap: 3 },
})
