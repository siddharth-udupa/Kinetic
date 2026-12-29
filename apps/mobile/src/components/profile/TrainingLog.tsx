import { type DistanceUnit, metersToDistance } from "@repo/units"
import { useState } from "react"
import { Pressable, useWindowDimensions, View } from "react-native"
import { FeedText } from "@/components/FeedText"
import { useTheme } from "@/hooks/useTheme"
import { countLabel, dayLabel, distanceLabel, type ProgressWeek, weekLabel } from "@/lib/progress"

export function TrainingLog({ week, unit, onDay }: {
  week: ProgressWeek, unit: DistanceUnit, onDay: (date: string) => void
}) {
  const { colors } = useTheme()
  const [width, setWidth] = useState(320)
  const { fontScale } = useWindowDimensions()
  const peak = Math.max(1, ...week.days.map(day => day.distance))
  const list = width < 7 * 44 || fontScale > 1.25
  return (
    <View className="rounded-2xl border border-line bg-surface p-4">
      <View className="flex-row flex-wrap items-center justify-between gap-x-2">
        <FeedText weight="700" accessibilityRole="header" className="text-lg tracking-tight text-ink">Training log</FeedText>
        <FeedText weight="600" className="text-sm text-ink">{distanceLabel(week.distance, unit)}</FeedText>
      </View>
      <FeedText className="mt-0.5 text-sm text-ink-secondary">
        {weekLabel(week.monday)} · {week.activeDays} active {week.activeDays === 1 ? "day" : "days"}
      </FeedText>
      <View className={list ? "mt-3" : "mt-3 flex-row"} onLayout={event => setWidth(event.nativeEvent.layout.width)}>
        {week.days.map(day => {
          const amount = metersToDistance(day.distance, unit)
          const size = day.count ? Math.max(14, 39 * Math.sqrt(day.distance / peak)) : 5
          const count = countLabel(day.count)
          const label = `${day.weekday}, ${dayLabel(day.date)}, ${count}, ${distanceLabel(day.distance, unit)}`
          return (
            <Pressable key={day.date} accessibilityRole={day.count ? "button" : "text"} accessibilityLabel={label}
              onPress={() => onDay(day.date)} disabled={!day.count}
              className={list ? "min-h-12 flex-row items-center gap-2 border-t border-line py-1 active:opacity-60"
                : "min-h-20 flex-1 items-center gap-1 py-1 active:opacity-60"}>
              <FeedText weight="600" className={list ? "flex-1 text-sm text-ink" : "text-xs text-ink-secondary"}>
                {list ? `${day.weekday} ${Number(day.date.slice(8))}` : day.weekday[0]}
              </FeedText>
              <View className="size-10 items-center justify-center">
                <View style={{ width: size, height: size, borderRadius: size / 2,
                  backgroundColor: day.count ? colors.accentSoft : colors.lineStrong,
                  borderColor: colors.accent, borderWidth: day.count ? 1.5 : 0 }} />
                {day.count > 0 && <FeedText weight="700" className="absolute text-xs text-accent-text">{day.count}</FeedText>}
              </View>
              <FeedText numberOfLines={1} adjustsFontSizeToFit weight="500" className="text-xs text-ink-secondary">
                {list ? distanceLabel(day.distance, unit) : amount || (day.distance ? "<.01" : "0")}
              </FeedText>
            </Pressable>
          )
        })}
      </View>
    </View>
  )
}
