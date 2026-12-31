import { useState } from "react"
import { Pressable, ScrollView, Text, View } from "react-native"
import { ChevronLeft, ChevronRight } from "lucide-react-native"
import { localMinute } from "@repo/validation/upload"
import { useTheme } from "@/hooks/useTheme"
import ActionModal from "@/components/ui/ActionModal"
import { Input } from "./Controls"

export default function TimeSheet({ start, value, stop, close, save }: {
  start: string; value: string; stop: boolean; close: () => void; save: (value: string) => void
}) {
  const { colors } = useTheme()
  const [date, setDate] = useState(() => new Date(value || localMinute(new Date())))
  const [hour, setHour] = useState(localMinute(date).slice(11, 13))
  const [minute, setMinute] = useState(localMinute(date).slice(14))
  const [month, setMonth] = useState(() => new Date(date.getFullYear(), date.getMonth(), 1))
  const [error, setError] = useState("")
  const dayAt = (day: number) => new Date(month.getFullYear(), month.getMonth(), day, 12)
  const count = new Date(month.getFullYear(), month.getMonth() + 1, 0).getDate()
  const today = localMinute(new Date()).slice(0, 10)

  function confirm() {
    const next = `${localMinute(date).slice(0, 11)}${hour.padStart(2, "0")}:${minute.padStart(2, "0")}`
    const parsed = new Date(next)
    if (!hour || !minute || !Number.isFinite(parsed.getTime()) || localMinute(parsed) !== next) {
      return setError("Enter a time from 00:00 to 23:59.")
    }
    if (!stop && parsed > new Date()) return setError("Start time can’t be in the future.")
    if (stop && next <= start) return setError("Stop time must be after start time.")
    save(next)
  }

  return (
    <ActionModal presentation="sheet" visible title={stop ? "Stop time" : "Start time"} onClose={close}>
      <ScrollView keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
        <View className="flex-row items-center justify-between">
          <Pressable accessibilityLabel="Previous month" accessibilityRole="button" className="p-3" onPress={() => setMonth(new Date(month.getFullYear(), month.getMonth() - 1, 1))}>
            <ChevronLeft color={colors.ink} size={20} />
          </Pressable>
          <Text className="font-bold text-base text-ink">{month.toLocaleDateString(undefined, { month: "long", year: "numeric" })}</Text>
          <Pressable accessibilityLabel="Next month" accessibilityRole="button" className="p-3" onPress={() => setMonth(new Date(month.getFullYear(), month.getMonth() + 1, 1))}>
            <ChevronRight color={colors.ink} size={20} />
          </Pressable>
        </View>
        <View className="flex-row flex-wrap">
          {["Su","Mo","Tu","We","Th","Fr","Sa"].map(label => (
            <Text key={label} style={{ width: "14.28%" }} className="text-center text-ink-muted py-1">{label}</Text>
          ))}
          {Array.from({ length: count + month.getDay() }, (_, index) => {
            const day = index + 1 - month.getDay()
            const candidate = dayAt(day)
            const key = localMinute(candidate).slice(0, 10)
            const selected = key === localMinute(date).slice(0, 10)
            const disabled = stop ? key < start.slice(0, 10) : key > today
            return day < 1 ? <View key={key} style={{ width: "14.28%" }} /> : (
              <Pressable key={key} accessibilityRole="button" accessibilityLabel={candidate.toDateString()}
                accessibilityState={{ selected, disabled }} disabled={disabled}
                onPress={() => { setDate(candidate); setError("") }}
                style={{ width: "14.28%" }} className="min-h-11 items-center justify-center">
                <Text className="text-center rounded-full font-semibold p-2" style={{
                  minWidth: 36, color: disabled ? colors.inkDisabled : selected ? colors.onAccent : colors.ink,
                  backgroundColor: selected ? colors.accent : colors.surface,
                }}>{day}</Text>
              </Pressable>
            )
          })}
        </View>
        <View className="flex-row items-center gap-2 my-3 border-t border-line pt-3">
          <Text className="flex-1 text-ink-secondary">{date.toLocaleDateString()} · 24h</Text>
          <Input accessibilityLabel="Hour" keyboardType="number-pad" selectTextOnFocus maxLength={2} value={hour}
            onChangeText={text => { setHour(text.replace(/\D/g, "")); setError("") }} placeholder="HH" />
          <Text className="text-ink font-bold">:</Text>
          <Input accessibilityLabel="Minute" keyboardType="number-pad" selectTextOnFocus maxLength={2} value={minute}
            onChangeText={text => { setMinute(text.replace(/\D/g, "")); setError("") }} placeholder="MM" />
        </View>
        {error && <Text accessibilityRole="alert" className="text-danger-text mb-2">{error}</Text>}
        <View className="flex-row items-center gap-3">
          {stop && value && <Pressable accessibilityRole="button" onPress={() => save("")} className="p-3">
            <Text className="font-semibold text-accent-text">Clear</Text>
          </Pressable>}
          <Pressable accessibilityRole="button" onPress={confirm} className="flex-1 rounded-xl bg-accent py-3">
            <Text className="text-center font-bold text-on-accent text-base">Done</Text>
          </Pressable>
        </View>
      </ScrollView>
    </ActionModal>
  )
}
