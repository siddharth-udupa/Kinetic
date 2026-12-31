import { Ionicons } from "@expo/vector-icons"
import type { ActivityDetailsType } from "@repo/types"
import { useIsFocused } from "expo-router"
import { useState } from "react"
import { ActivityIndicator, Keyboard, Pressable, ScrollView, View } from "react-native"
import { FeedText } from "@/components/FeedText"
import { useAthlete } from "@/components/profile/AthleteProvider"
import { FormMessage, SaveButton } from "@/components/profile/FormControls"
import { GearForm, GearIcon, GearList } from "@/components/profile/GearControls"
import { ReadFailure, TextAction } from "@/components/profile/ProfileUI"
import { ActionModal } from "@/components/ui/ActionModal"
import { useProfileData, useProfileWrite } from "@/hooks/useProfile"
import { useTheme } from "@/hooks/useTheme"

type Assignment = Pick<ActivityDetailsType, "gear">

function GearPicker({ current, data, close }: {
  current: Assignment["gear"], data: ActivityDetailsType, close: () => void
}) {
  const { colors } = useTheme()
  const { gearScope, refreshGear } = useAthlete()
  const write = useProfileWrite(gearScope.userId, refreshGear)
  const [adding, setAdding] = useState(false)
  const previousId = current?.id ?? null
  const [selected, setSelected] = useState(previousId)
  const assignment = { activityId: data.activityId, previousId }
  const initialKind = data.type === "ride" ? "bike" : data.type === "swim" ? "other" : "shoes"
  const done = () => { Keyboard.dismiss(); close() }
  function back() {
    if (write.pending) return
    if (write.error) refreshGear()
    if (adding && !write.error) {
      Keyboard.dismiss()
      setAdding(false)
    } else done()
  }
  async function save() {
    if (await write.send("profile/gear/activity", { ...assignment, gearId: selected })) done()
  }

  return (
    <ActionModal presentation="sheet" visible title={adding ? "Add gear" : "Workout gear"} onClose={back}>
      <ScrollView key={adding ? "add" : "choose"} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}
        pointerEvents={write.pending ? "none" : "auto"} contentContainerStyle={{ paddingBottom: 6 }}>
        {adding ? <>
          <TextAction label="Back to gear" onPress={back} />
          <GearForm initialKind={initialKind} assignment={assignment} write={write} saved={done} />
        </> : <>
          <View className="flex-row flex-wrap items-center justify-between gap-x-2">
            <FeedText className="text-sm text-ink-secondary">Choose one item</FeedText>
            <TextAction label="Add gear" onPress={() => { write.clearError(); setAdding(true) }} />
          </View>
          {current?.retired && <FeedText className="py-2 text-sm leading-5 text-ink-secondary">
            {current.name} is retired. Keep it on this activity or select a replacement.
          </FeedText>}
          <Pressable accessibilityRole="radio" accessibilityState={{ checked: selected === null }}
            onPress={() => { write.clearError(); setSelected(null) }}
            className="min-h-14 flex-row items-center justify-between border-t border-line active:opacity-60">
            <FeedText weight="600" className="text-base text-ink">No gear</FeedText>
            <Ionicons name={selected === null ? "radio-button-on" : "radio-button-off"} size={22}
              color={selected === null ? colors.accentText : colors.inkMuted} />
          </Pressable>
          <GearList scope={gearScope} unit={data.user.preferences?.distanceUnit ?? "metric"} retired={false}
            selected={selected} choose={item => { write.clearError(); setSelected(item.id) }} />
        </>}
      </ScrollView>
      {!adding && <View className="gap-2 border-t border-line pt-3">
        <FormMessage message={write.error} />
        <SaveButton label={previousId && !selected ? "Remove from workout" : "Save gear"} onPress={save}
          pending={write.pending} disabled={selected === previousId} />
      </View>}
    </ActionModal>
  )
}

export function ActivityGear({ data, initialRevision }: { data: ActivityDetailsType, initialRevision: string }) {
  const { colors } = useTheme()
  const focused = useIsFocused()
  const { gearScope } = useAthlete()
  const [editing, setEditing] = useState<Assignment>()
  // The detail request already includes the original gear. Refresh the small
  // projection alone when the library changes while this workout is open.
  const changed = initialRevision !== gearScope.revision
  const result = useProfileData<Assignment>({ ...gearScope, active: focused && changed && !editing },
    `profile/gear/activity?activityId=${data.activityId}`)
  if (data.startTime && new Date(data.startTime).getTime() > Date.now()) return null
  if (changed && result.error) return <ReadFailure label="workout gear" {...result} />
  if (changed && result.loading && !editing) return <ActivityIndicator color={colors.accent} />
  const gear = changed ? result.data?.gear : data.gear
  return (
    <View>
      <Pressable accessibilityRole="button" accessibilityLabel={gear ? `Change gear, ${gear.name}` : "Assign gear"}
        onPress={() => setEditing({ gear: gear ?? null })}
        className="min-h-16 flex-row items-center gap-3 rounded-2xl bg-activity-card p-4 active:opacity-60">
        {gear ? <GearIcon kind={gear.kind} retired={gear.retired} /> : <Ionicons name="bag-add-outline" size={24} color={colors.accentText} />}
        <View className="flex-1 gap-1">
          <FeedText weight="700" className="text-base text-activity-ink">{gear ? gear.name : "Assign gear"}</FeedText>
          <FeedText className="text-sm text-activity-ink-secondary">
            {gear ? gear.retired ? "Gear · Retired" : "Gear · Change or remove" : "Track distance on your equipment"}
          </FeedText>
        </View>
        <Ionicons name="chevron-forward" size={18} color={colors.activityInkSecondary} />
      </Pressable>
      {editing && <GearPicker data={data} current={editing.gear} close={() => setEditing(undefined)} />}
    </View>
  )
}
