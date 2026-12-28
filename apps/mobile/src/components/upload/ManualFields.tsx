import { useState } from "react"
import { Keyboard, Pressable, ScrollView, Text, TextInput, View } from "react-native"
import { Bike, CalendarDays, Check, ChevronDown, Footprints, Mountain, PersonStanding, Waves } from "lucide-react-native"
import type { ManualActivityInput } from "@repo/validation"
import { numericInput, type Entry, type Units } from "@repo/validation/upload"
import { useTheme } from "@/hooks/useTheme"
import ActionModal from "@/components/ui/ActionModal"
import { Field, Input, Pair } from "./Controls"
import TimeSheet from "./TimeSheet"

type Sport = ManualActivityInput["type"]
const icons = { run: Footprints, walk: PersonStanding, ride: Bike, hike: Mountain, swim: Waves }
const duration = [["hr", "Hours"], ["min", "Minutes"], ["sec", "Seconds"]] as const
const times = [["startTime", "Start time"], ["endTime", "Stop time"]] as const

export default function ManualFields({ entry, change, sport, setSport, units, setUnits, errors, position }: {
  entry: Entry
  change: (key: keyof Entry, value: string) => void
  sport: Sport
  setSport: (sport: Sport) => void
  units: Units
  setUnits: (units: Units) => void
  position: (key: keyof Entry, y: number) => void
  errors: Partial<Record<keyof Entry, string>>
}) {
  const { colors } = useTheme()
  const [sheet, show] = useState<"sport" | "startTime" | "endTime" | null>(null)
  const Icon = icons[sport]
  const durationError = errors.hr || errors.min || errors.sec

  function number(key: keyof Entry, text: string, decimal = true) {
    const next = numericInput(text, decimal)
    if (next !== null) change(key, next)
  }

  function measurement(key: "distance" | "elevationGain" | "elevationLoss", label: string, unit: keyof Units) {
    const distance = unit === "distanceUnit"
    return (
      <Field label={label} optional={!distance} error={errors[key]} onPosition={y => position(key, y)}>
        <View className="flex-row items-center gap-2">
          <View className="flex-1">
            <Input accessibilityLabel={label} invalid={!!errors[key]} keyboardType="decimal-pad"
              placeholder="0" value={entry[key]} onChangeText={value => number(key, value)} />
          </View>
          <View className="w-28">
            <Pair labels={distance ? ["km", "mi"] : ["m", "ft"]} second={units[unit] === (distance ? "imperial" : "feet")}
              select={second => setUnits({ ...units, [unit]: distance ? (second ? "imperial" : "metric") : (second ? "feet" : "meters") })} />
          </View>
        </View>
      </Field>
    )
  }

  return (
    <>
      <Field label="Sport">
        <Pressable accessibilityRole="button" accessibilityLabel={`Sport, ${sport}`}
          onPress={() => { Keyboard.dismiss(); show("sport") }}
          className="flex-row items-center gap-3 min-h-12 px-3 border border-line-strong rounded-xl active:bg-surface-muted">
          <Icon size={21} color={colors.accentText} />
          <Text className="flex-1 capitalize text-ink font-semibold text-base">{sport}</Text>
          <ChevronDown color={colors.inkMuted} size={18} />
        </Pressable>
      </Field>
      {times.map(([key, label]) => (
        <Field key={key} label={label} optional={key === "endTime"} error={errors[key]} onPosition={y => position(key, y)}>
          <Pressable accessibilityRole="button" onPress={() => { Keyboard.dismiss(); show(key) }}
            className="flex-row items-center gap-2 min-h-12 px-3 border rounded-xl active:bg-surface-muted"
            style={{ borderColor: errors[key] ? colors.danger : colors.lineStrong }}>
            <CalendarDays size={19} color={colors.inkMuted} />
            <Text className="flex-1 text-base" style={{ color: entry[key] ? colors.ink : colors.inkMuted }}>
              {entry[key] ? new Date(entry[key]).toLocaleString(undefined, {
                day: "numeric", month: "short", year: "numeric", hour: "numeric", minute: "2-digit",
              }) : "Add stop time"}
            </Text>
            <ChevronDown color={colors.inkMuted} size={18} />
          </Pressable>
        </Field>
      ))}
      <Text accessibilityRole="header" className="text-xl tracking-tight font-bold text-ink border-t border-line pt-4">Workout metrics</Text>
      {measurement("distance", "Distance", "distanceUnit")}
      <Field label="Duration" error={durationError} onPosition={y => position("hr", y)}>
        <View className="flex-row border rounded-xl overflow-hidden" style={{ borderColor: durationError ? colors.danger : colors.lineStrong }}>
          {duration.map(([key, label], index) => (
            <View key={key} className="flex-1 flex-row items-center pr-2 border-line" style={{ borderLeftWidth: index ? 1 : 0 }}>
              <TextInput accessibilityLabel={label} className="flex-1 min-h-12 text-center text-ink text-base focus:bg-accent-soft"
                keyboardType="number-pad" placeholder="0" placeholderTextColor={colors.inkMuted}
                value={entry[key]} onChangeText={value => number(key, value, false)} />
              <Text className="text-ink-secondary">{key}</Text>
            </View>
          ))}
        </View>
      </Field>
      {measurement("elevationGain", "Elevation gain", "elevUnitGain")}
      {measurement("elevationLoss", "Elevation loss", "elevUnitLoss")}
      <ActionModal presentation="sheet" visible={sheet === "sport"} title="Sport" onClose={() => show(null)}>
        <ScrollView>
          {(Object.keys(icons) as Sport[]).map(item => {
            const SportIcon = icons[item]
            const selected = sport === item
            return (
              <Pressable key={item} accessibilityRole="radio" accessibilityState={{ checked: selected }}
                onPress={() => { setSport(item); show(null) }}
                className={`flex-row items-center gap-3 rounded-xl p-4 ${selected ? "bg-accent-soft" : "active:bg-surface-muted"}`}>
                <SportIcon size={22} color={selected ? colors.accentText : colors.inkSecondary} />
                <Text className="flex-1 capitalize text-base font-semibold text-ink">{item}</Text>
                {selected && <Check size={20} color={colors.accentText} />}
              </Pressable>
            )
          })}
        </ScrollView>
      </ActionModal>
      {sheet && sheet !== "sport" && <TimeSheet value={entry[sheet]} start={entry.startTime}
        stop={sheet === "endTime"} close={() => show(null)} save={value => { change(sheet, value); show(null) }} />}
    </>
  )
}
