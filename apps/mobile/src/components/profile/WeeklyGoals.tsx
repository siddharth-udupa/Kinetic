import { Ionicons } from "@expo/vector-icons"
import type { ProfileProgress, WeeklyGoal } from "@repo/types"
import { type DistanceUnit, distanceUnitLabel } from "@repo/units"
import { useState } from "react"
import { Pressable, ScrollView, TextInput, View } from "react-native"
import Svg, { Circle } from "react-native-svg"
import { FeedText } from "@/components/FeedText"
import { feedSport } from "@/components/feedSport"
import { ActionModal } from "@/components/ui/ActionModal"
import { type ProfileScope, useProfileWrite } from "@/hooks/useProfile"
import { useTheme } from "@/hooks/useTheme"
import { dayLabel, type HistoryFilter, progressCalendar, shiftDay, type SportFilter, weekLabel } from "@/lib/progress"
import { activeGoal, type GoalMetric, goalProgress, goalValue, parseGoal } from "@/lib/training"
import { useAthlete } from "./AthleteProvider"
import { ChoiceRow, FormMessage, SaveButton } from "./FormControls"
import { SportChips, TextAction } from "./ProfileUI"

type GoalProps = {
  scope: ProfileScope
  sport: SportFilter
  unit: DistanceUnit
  monday: string
  goals: WeeklyGoal[]
}

const metrics = [
  { value: "count", label: "Activities" },
  { value: "distance", label: "Distance" },
  { value: "duration", label: "Time" },
] as const

function GoalForm({ scope, sport, unit, monday, goals, close, write }: GoalProps & {
  close: () => void, write: ReturnType<typeof useProfileWrite>
}) {
  const { colors } = useTheme()
  const existing = activeGoal(goals, sport, monday)
  const [metric, setMetric] = useState<GoalMetric>(existing?.metric ?? "count")
  const initial = existing ? goalValue(existing.metric, existing.target, unit) : ""
  const [draft, setDraft] = useState(initial)
  const target = existing && metric === existing.metric && draft === initial ? existing.target : parseGoal(metric, draft, unit)
  const suffix = metric === "duration" ? "minutes" : metric === "distance" ? distanceUnitLabel(unit)
    : sport === "all" ? "activities" : `${sport}s`
  async function save(amount: number) {
    if (await write.send("profile/goals", { week: monday, timeZone: scope.zone, sport, metric, target: amount })) close()
  }
  return (
    <View className="gap-3">
      <ChoiceRow options={metrics} selected={metric} onChange={value => {
        if (metric === value) return
        setMetric(value)
        setDraft(existing?.metric === value ? initial : "")
      }} />
      <View className="flex-row items-center gap-3 rounded-xl border border-line-strong px-4">
        <TextInput value={draft} onChangeText={setDraft} maxLength={9} editable={!write.pending}
          keyboardType={metric === "distance" ? "decimal-pad" : "number-pad"}
          accessibilityLabel={`Weekly target in ${suffix}`} placeholder="Target" placeholderTextColor={colors.inkMuted}
          className="min-h-14 flex-1 text-xl font-semibold text-ink" />
        <FeedText weight="500" className="text-base text-ink-secondary">{suffix}</FeedText>
      </View>
      <FeedText className="text-sm leading-5 text-ink-secondary">
        Repeats every Monday from {dayLabel(monday)}. Each sport has its own goal.
      </FeedText>
      <FormMessage message={write.error || (draft && !target ? `Enter a positive target in ${suffix}.` : "")} />
      <SaveButton label="Save goal" onPress={() => target && save(target)} pending={write.pending} disabled={!target} />
      {existing && <View className="items-center">
        <TextAction label={`End goal from ${dayLabel(monday)}`} onPress={() => save(0)} disabled={write.pending} />
      </View>}
    </View>
  )
}

function GoalEditor(props: GoalProps & { close: () => void }) {
  const { refreshProgress } = useAthlete()
  const write = useProfileWrite(props.scope.userId, refreshProgress)
  const [sport, setSport] = useState(props.sport)
  const [when, setWhen] = useState<"now" | "next">("now")
  const monday = shiftDay(props.monday, when === "now" ? 0 : 7)
  return (
    <ActionModal visible presentation="sheet" title="Weekly goals" onClose={() => !write.pending && props.close()}>
      <ScrollView pointerEvents={write.pending ? "none" : "auto"} keyboardShouldPersistTaps="handled" contentContainerStyle={{ gap: 12, paddingBottom: 4 }}>
        <View className="-mx-4"><SportChips sport={sport} onSelect={setSport} /></View>
        <ChoiceRow options={[{ value: "now", label: "This week" }, { value: "next", label: "Next week" }]}
          selected={when} onChange={setWhen} />
        <FeedText weight="600" className="text-sm text-ink-secondary">{weekLabel(monday)}</FeedText>
        <GoalForm key={`${sport}/${monday}`} {...props} monday={monday} sport={sport} write={write} />
      </ScrollView>
    </ActionModal>
  )
}

function GoalRing({ fraction }: { fraction: number }) {
  const { colors } = useTheme()
  const length = Math.PI * 48
  return (
    <View className="size-14 items-center justify-center" aria-hidden>
      <Svg width={56} height={56} style={{ position: "absolute" }}>
        <Circle cx={28} cy={28} r={24} stroke={colors.line} fill="none" strokeWidth={5} />
        {fraction > 0 && <Circle cx={28} cy={28} r={24} stroke={fraction === 1 ? colors.success : colors.accent}
          strokeWidth={5} strokeDasharray={[length, length]} strokeDashoffset={length * (1 - fraction)}
          strokeLinecap="round" fill="none" transform="rotate(-90 28 28)" />}
      </Svg>
      {fraction === 1 ? <Ionicons name="checkmark" size={24} color={colors.successText} />
        : <FeedText weight="700" maxFontSizeMultiplier={1.15} className="text-xs text-ink">{Math.floor(fraction * 100)}%</FeedText>}
    </View>
  )
}

export function WeeklyGoals({ scope, sport, unit, data, openHistory }: {
  scope: ProfileScope, sport: SportFilter, unit: DistanceUnit, data: ProfileProgress,
  openHistory: (filter: HistoryFilter) => void
}) {
  const [edit, setEdit] = useState(false)
  const { colors } = useTheme()
  const goals = data.goals ?? []
  const monday = shiftDay(data.firstMonday, 77)
  const next = shiftDay(monday, 7)
  const goal = activeGoal(goals, sport, monday)
    ?? (sport === "all" ? goals.find(row => row.week <= monday && row.target) : undefined)
  const selected = goal?.sport ?? sport
  const scheduled = goals.find(row => row.sport === selected && row.week === next)
  const name = selected === "all" ? "All sports" : feedSport(selected).label
  const week = progressCalendar(data, selected)[11]
  const progress = goal ? goalProgress(goal, week, unit) : null
  return (
    <View className="grow rounded-2xl border border-line bg-surface px-4 pb-1 pt-4">
      <FeedText accessibilityRole="header" weight="700" className="text-base tracking-tight text-ink">Weekly goal</FeedText>
      <FeedText className="mt-1 text-xs text-ink-secondary">{name} · This week</FeedText>
      {progress ? (
        <Pressable accessibilityRole="button" accessibilityHint="View contributing activities"
          onPress={() => openHistory({ sport: selected, week: monday })} className="mt-3 grow items-start gap-1.5 pb-2 active:opacity-60">
          <GoalRing fraction={progress.fraction} />
          <FeedText weight="700" className="text-base text-ink">{progress.label}</FeedText>
          <FeedText weight="500" className={progress.remaining ? "text-xs text-ink-secondary" : "text-xs text-success-text"}>
            {progress.status}
          </FeedText>
          {progress.incomplete && <FeedText className="text-xs text-ink-secondary">Time from {week.timed} of {week.count}</FeedText>}
        </Pressable>
      ) : (
        <View className="grow items-start gap-2 py-3">
          <Ionicons name="flag-outline" size={28} color={colors.accentText} />
          <FeedText className="text-sm leading-5 text-ink-secondary">Choose a weekly distance, time or number of activities.</FeedText>
        </View>
      )}
      {scheduled && <FeedText className="mt-2 text-xs text-ink-secondary">
        {scheduled.target ? "New target next week" : "Ends this Sunday"}
      </FeedText>}
      <TextAction label={goal || scheduled ? "Manage goals" : "Set a goal"} onPress={() => setEdit(true)} />
      {edit && <GoalEditor scope={scope} sport={selected} unit={unit} monday={monday} goals={goals} close={() => setEdit(false)} />}
    </View>
  )
}
