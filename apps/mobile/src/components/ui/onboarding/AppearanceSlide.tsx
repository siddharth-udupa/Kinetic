import { useMemo } from "react"
import { View } from "react-native"
import Svg, { Path, Rect } from "react-native-svg"
import { getColors } from "@repo/shared"
import { THEME_LABELS, TIME_LABELS } from "@repo/units"
import { type Fields, Label, Segments, SlideHeading, SlideShell } from "./Slide"

export const themeLabels = { ...THEME_LABELS, system: "System" }
const elevation = "M0 51 18 45 26 47 43 33 54 39 65 30 74 32 91 18 106 31 112 29 128 39"

function Preview({ tone, viewBox = "0 0 128 64" }: { tone: "light" | "dark"; viewBox?: string }) {
  const colors = getColors(tone)
  return (
    <View className="flex-1 overflow-hidden">
      <Svg width="100%" height="100%" viewBox={viewBox} preserveAspectRatio="none">
        <Rect width={128} height={64} fill={colors.surface} />
        <Rect x={10} y={10} width={34} height={5} rx={2.5} fill={colors.ink} />
        <Rect x={10} y={19} width={22} height={3} rx={1.5} fill={colors.lineStrong} />
        <Path d={`${elevation}V64H0Z`} fill={colors.chartFill} />
        <Path d={elevation} fill="none" stroke={colors.chartLine} strokeWidth={2.5} strokeLinejoin="round" />
      </Svg>
    </View>
  )
}

const themes = (["system", "light", "dark"] as const).map((value) => ({
  value,
  label: themeLabels[value],
  preview: (
    <View className="w-full p-1 py-2">
      <View className="h-[48px] flex-row overflow-hidden rounded-md border border-line-strong">
        {value === "system" ? (
          <>
            <Preview tone="light" viewBox="0 0 64 64" />
            <Preview tone="dark" viewBox="64 0 64 64" />
          </>
        ) : <Preview tone={value} />}
      </View>
    </View>
  ),
}))

export default function AppearanceSlide({ prefs, onChange, ...navigation }: Fields) {
  const sampleTime = useMemo(() => new Date(), [])
  const twelveHour = prefs.timeFormat === "12h"
  const time = sampleTime.toLocaleTimeString("en-US", {
    hour: twelveHour ? "numeric" : "2-digit",
    minute: "2-digit",
    hourCycle: twelveHour ? "h12" : "h23",
  })
  return (
    <SlideShell {...navigation}>
      <SlideHeading title="Appearance" />
      <Label weight="semibold" className="mb-2.5 text-[14px] text-ink">Theme</Label>
      <Segments label="Theme" options={themes} value={prefs.theme} onChange={(value) => onChange("theme", value)} />
      <View className="mt-6 mb-2.5 flex-row flex-wrap items-baseline gap-3">
        <Label weight="semibold" className="text-[14px] text-ink">Time format</Label>
        <Label className="text-[14px] text-ink-secondary tabular-nums">{time}</Label>
      </View>
      <Segments label="Time format" value={prefs.timeFormat} onChange={(value) => onChange("timeFormat", value)}
        options={[
          { label: TIME_LABELS["24h"], value: "24h" },
          { label: TIME_LABELS["12h"], value: "12h" },
        ]} />
    </SlideShell>
  )
}
