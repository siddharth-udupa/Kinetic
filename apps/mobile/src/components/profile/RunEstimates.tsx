import { Ionicons } from "@expo/vector-icons"
import type { RecentRun } from "@repo/types"
import { formatDurationShort, formatPace, type PaceUnit } from "@repo/units"
import { useRouter } from "expo-router"
import { useState } from "react"
import { Pressable, ScrollView, TextInput, View } from "react-native"
import { FeedText } from "@/components/FeedText"
import { ActionModal } from "@/components/ui/ActionModal"
import { type ProfileScope, useProfileData } from "@/hooks/useProfile"
import { useTheme } from "@/hooks/useTheme"
import { finishTime, paceSeconds, type RunningEstimate, runningEstimate } from "@/lib/estimates"
import { dayLabel } from "@/lib/progress"
import { eventName } from "@/lib/records"
import { ChoiceRow } from "./FormControls"
import { ReadFailure, TextAction } from "./ProfileUI"

function PaceCalculator({ unit, close }: { unit: PaceUnit, close: () => void }) {
  const { colors } = useTheme()
  const [pace, setPace] = useState(unit)
  const [minutes, setMinutes] = useState("")
  const [seconds, setSeconds] = useState("")
  const value = paceSeconds(minutes, seconds)
  return (
    <ActionModal visible presentation="sheet" title="Pace calculator" onClose={close}>
      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ gap: 12 }}>
        <FeedText className="text-sm leading-5 text-ink-secondary">
          Enter the pace you want to hold for the full distance.
        </FeedText>
        <ChoiceRow selected={pace} onChange={setPace} options={[
          { label: "Minutes / km", value: "min/km" }, { label: "Minutes / mile", value: "min/mi" },
        ]} />
        <View className="flex-row items-center gap-2">
          <TextInput accessibilityLabel="Pace minutes" keyboardType="number-pad" value={minutes} onChangeText={setMinutes}
            placeholder="Min" placeholderTextColor={colors.inkMuted} maxLength={2}
            className="min-h-14 flex-1 rounded-xl border border-line-strong text-center text-2xl font-semibold text-ink" />
          <FeedText weight="700" className="text-2xl text-ink">:</FeedText>
          <TextInput accessibilityLabel="Pace seconds" keyboardType="number-pad" value={seconds} onChangeText={setSeconds}
            placeholder="Sec" placeholderTextColor={colors.inkMuted} maxLength={2}
            className="min-h-14 flex-1 rounded-xl border border-line-strong text-center text-2xl font-semibold text-ink" />
        </View>
        {!!(minutes || seconds) && !value && <FeedText className="text-sm text-danger-text">
          Enter a positive pace with seconds between 0 and 59.
        </FeedText>}
        <View accessibilityLiveRegion="polite">
          {[5000, 10000, 21097.5, 42195].map(metres => (
            <View key={metres} className="min-h-14 flex-row flex-wrap items-center justify-between gap-1 border-t border-line py-3">
              <FeedText weight="600" className="text-base text-ink">{eventName(Math.round(metres))}</FeedText>
              <FeedText weight="700" className="text-xl text-ink" style={{ fontVariant: ["tabular-nums"] }}>
                {value ? formatDurationShort(finishTime(value, pace, metres)) : "—"}
              </FeedText>
            </View>
          ))}
        </View>
      </ScrollView>
    </ActionModal>
  )
}

function EstimateDetail({ estimate, close }: { estimate: RunningEstimate, close: () => void }) {
  const { colors } = useTheme()
  const router = useRouter()
  const { inputs, checks, error, distance, lower, upper } = estimate
  return (
    <ActionModal visible presentation="sheet" title={`${eventName(distance)} estimate`} onClose={close}>
      <ScrollView contentContainerStyle={{ paddingRight: 5 }}>
        <FeedText weight="700" className="text-2xl tracking-tight text-ink">
          {formatDurationShort(lower)} – {formatDurationShort(upper)}
        </FeedText>
        <FeedText className="py-3 text-sm leading-5 text-ink-secondary">
          We use the middle time of your three latest running days at this distance. Each day contributes its fastest continuous section. The change compares this estimate with the previous set of three.
        </FeedText>
        <FeedText className="pb-4 text-sm leading-5 text-ink-secondary">
          The range adds and subtracts the average error of {formatDurationShort(error)}. We checked {checks} later results against estimates made from the three days before each one. Terrain and your effort on the day can change the outcome.
        </FeedText>
        {inputs.map((row, index) => (
          <View key={row.activityId}>
            {(index === 0 || index === 3) && <FeedText weight="700" className="py-2 text-base text-ink">
              {index === 0 ? "Latest three" : "Earlier results"}
            </FeedText>}
            <Pressable accessibilityRole="link" onPress={() => {
              close()
              router.push({ pathname: "/activities/[id]", params: { id: row.activityId, tab: "best_efforts" } })
            }} className="min-h-14 flex-row items-center gap-2 border-t border-line py-3 active:opacity-60">
              <View className="flex-1 gap-0.5">
                <FeedText weight="600" numberOfLines={2} className="text-base text-ink">{row.title}</FeedText>
                <FeedText className="text-xs text-ink-secondary">{dayLabel(row.date)}</FeedText>
              </View>
              <FeedText weight="700" className="text-base text-ink">{formatDurationShort(row.duration)}</FeedText>
              <Ionicons name="chevron-forward" size={16} color={colors.inkMuted} />
            </Pressable>
          </View>
        ))}
      </ScrollView>
    </ActionModal>
  )
}

export function RunEstimates({ scope, unit, today }: { scope: ProfileScope, unit: PaceUnit, today: string }) {
  const { colors } = useTheme()
  const result = useProfileData<RecentRun[]>(scope, `profile/runs?timeZone=${encodeURIComponent(scope.zone)}`)
  const [selected, setSelected] = useState<number | "pace" | null>(null)
  const estimates = [5000, 10000].map(distance => runningEstimate(result.data ?? [], distance, today))
    .filter(value => value !== null)
  const detail = estimates.find(row => row.distance === selected)
  const close = () => setSelected(null)
  return (
    <View className="rounded-2xl border border-line bg-surface px-4 pb-1 pt-4">
      <View className="flex-row flex-wrap items-center justify-between gap-1">
        <FeedText weight="700" accessibilityRole="header" className="text-lg tracking-tight text-ink">Run estimates</FeedText>
        {!!estimates.length && <FeedText className="text-xs text-ink-secondary">As of {dayLabel(today)}</FeedText>}
      </View>
      {result.error && <ReadFailure label="run estimates" {...result} />}
      {result.data && !estimates.length && <FeedText className="pt-2 text-sm leading-5 text-ink-secondary">
        For a 5K or 10K estimate, record that distance on five days in the past 90 days, including one in the last four weeks.
      </FeedText>}
      {estimates.map(item => (
        <Pressable key={item.distance} accessibilityRole="button" accessibilityHint="See the range and source runs"
          onPress={() => setSelected(item.distance)} className="flex-row flex-wrap items-center justify-between gap-2 py-3 active:opacity-60">
          <View className="min-h-11 min-w-11 items-center justify-center rounded-xl bg-accent-soft px-1.5">
            <FeedText weight="700" className="text-sm text-accent-text">{eventName(item.distance)}</FeedText>
          </View>
          <View className="min-w-24 flex-1 gap-0.5">
            <FeedText weight="700" className="text-xl tracking-tight text-ink">{formatDurationShort(item.duration)}</FeedText>
            <FeedText className="text-xs text-ink-secondary">{formatPace(item.duration, item.distance, unit)}</FeedText>
          </View>
          <FeedText weight="600" className={item.change < 0 ? "text-xs text-success-text" : "text-xs text-ink-secondary"}>
            {item.change ? `${formatDurationShort(Math.abs(item.change))} ${item.change < 0 ? "faster" : "slower"}` : "No change"}
          </FeedText>
          <Ionicons name="chevron-forward" size={16} color={colors.inkMuted} />
        </Pressable>
      ))}
      <View className={estimates.length ? "items-start border-t border-line" : "items-start"}>
        <TextAction label="Pace calculator" onPress={() => setSelected("pace")} chevron />
      </View>
      {selected === "pace" && <PaceCalculator unit={unit} close={close} />}
      {detail && <EstimateDetail estimate={detail} close={close} />}
    </View>
  )
}
