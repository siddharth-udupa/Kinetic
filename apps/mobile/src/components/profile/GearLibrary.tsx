import { Ionicons } from "@expo/vector-icons"
import type { GearItem } from "@repo/types"
import type { DistanceUnit } from "@repo/units"
import { useRouter } from "expo-router"
import { useState } from "react"
import { ActivityIndicator, Keyboard, Pressable, ScrollView, View } from "react-native"
import { FeedText } from "@/components/FeedText"
import { ActionModal } from "@/components/ui/ActionModal"
import { useProfileData, useProfileWrite } from "@/hooks/useProfile"
import { useTheme } from "@/hooks/useTheme"
import { countLabel, distanceLabel } from "@/lib/progress"
import { useAthlete } from "./AthleteProvider"
import { ChoiceRow, FormMessage } from "./FormControls"
import { GearForm, GearIcon, GearList } from "./GearControls"
import { ReadFailure, TextAction } from "./ProfileUI"
import { WorkoutList } from "./WorkoutList"

type Screen = { kind: "list" } | { kind: "detail", id: string } | { kind: "form", item?: GearItem }
  | { kind: "delete" | "link", item: GearItem }

export function GearLibrary({ unit, close }: { unit: DistanceUnit, close: () => void }) {
  const { colors } = useTheme()
  const router = useRouter()
  const { gearScope: scope, refreshGear } = useAthlete()
  const write = useProfileWrite(scope.userId, refreshGear)
  const [screen, setScreen] = useState<Screen>({ kind: "list" })
  const [retired, setRetired] = useState(false)
  const [notice, setNotice] = useState("")
  const selected = screen.kind === "detail" ? screen.id : screen.kind === "list" ? undefined : screen.item?.id
  const detail = useProfileData<GearItem>({ ...scope, active: screen.kind === "detail" }, `profile/gear/item?id=${selected}`)
  const item = detail.data

  function show(next: Screen, message = "") {
    Keyboard.dismiss()
    write.clearError()
    setNotice(message)
    setScreen(next)
  }
  function dismiss() {
    if (write.pending) return
    if (write.error) refreshGear()
    close()
  }
  function back() {
    if (screen.kind === "list") return dismiss()
    if (write.pending) return
    if (write.error) refreshGear()
    if (screen.kind === "detail" || !selected) show({ kind: "list" })
    else show({ kind: "detail", id: selected })
  }
  async function toggle(gear: GearItem) {
    const { id, kind, name, revision } = gear
    if (await write.send("profile/gear", { id, name, kind, revision, retired: !gear.retired })) {
      setRetired(!gear.retired)
      show({ kind: "detail", id }, gear.retired ? "Available for new activities." : "Retired. Your activity history is unchanged.")
    }
  }
  async function remove(gear: GearItem) {
    if (await write.send("profile/gear", { id: gear.id, revision: gear.revision }, "DELETE")) {
      show({ kind: "list" }, "Gear deleted. Your activities are unchanged.")
    }
  }
  async function link(id: string, activityId: string) {
    if (await write.send("profile/gear/activity", { activityId, gearId: id, previousId: null })) {
      show({ kind: "detail", id }, "Activity linked.")
    }
  }
  function open(id: string) {
    close()
    router.push({ pathname: "/activities/[id]", params: { id } })
  }

  const title = screen.kind === "list" ? "Gear" : screen.kind === "form" ? screen.item ? "Edit gear" : "Add gear" :
    screen.kind === "link" ? "Link an activity" : screen.kind === "delete" ? "Delete gear?" : "Gear details"

  return (
    <ActionModal visible presentation="sheet" title={title} onClose={back} onCloseButton={dismiss}>
      <ScrollView key={screen.kind} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}
        pointerEvents={write.pending ? "none" : "auto"} contentContainerStyle={{ paddingBottom: 6, gap: 8 }}>
        {screen.kind !== "list" && screen.kind !== "delete" &&
          <TextAction label={screen.kind === "detail" || !selected ? "Back to gear" : "Back to details"} onPress={back} />}
        {!!notice && <FeedText accessibilityLiveRegion="polite" className="text-sm text-ink-secondary">{notice}</FeedText>}
        {screen.kind !== "form" && <FormMessage message={write.error} />}
        {screen.kind === "list" && <>
          <ChoiceRow options={[{ value: "active", label: "Active" }, { value: "retired", label: "Retired" }]}
            selected={retired ? "retired" : "active"} onChange={key => { setRetired(key === "retired"); setNotice("") }} />
          <View className="flex-row items-center justify-between gap-2">
            <View className="flex-row items-center gap-1.5">
              <Ionicons name="lock-closed-outline" size={15} color={colors.inkSecondary} />
              <FeedText className="text-sm text-ink-secondary">Only you</FeedText>
            </View>
            <TextAction label="Add gear" onPress={() => show({ kind: "form" })} />
          </View>
          <GearList scope={scope} unit={unit} retired={retired} choose={row => show({ kind: "detail", id: row.id })} />
        </>}
        {screen.kind === "form" && <GearForm item={screen.item} write={write} saved={id => {
          setRetired(screen.item?.retired ?? false)
          show({ kind: "detail", id }, screen.item ? "Changes saved." : "Gear added.")
        }} />}
        {screen.kind === "detail" && <>
          {detail.error && <ReadFailure label="gear details" {...detail} />}
          {detail.loading && !item && <ActivityIndicator color={colors.accent} />}
          {item && <>
            <View className="flex-row items-center gap-3 pb-1">
              <GearIcon kind={item.kind} retired={item.retired} />
              <FeedText weight="700" className="flex-1 text-xl tracking-tight text-ink">{item.name}</FeedText>
              <TextAction label="Edit" onPress={() => show({ kind: "form", item })} />
            </View>
            <View className="flex-row flex-wrap items-baseline justify-between gap-2">
              <FeedText weight="800" className="text-3xl tracking-tight text-ink">{distanceLabel(item.distance, unit)}</FeedText>
              <FeedText className="text-sm text-ink-secondary">{countLabel(item.count)}</FeedText>
            </View>
            <View className="flex-row flex-wrap items-center justify-between gap-x-3">
              {item.retired ? <FeedText weight="600" className="text-sm text-ink-secondary">Retired</FeedText> :
                <TextAction label="Link an activity" onPress={() => show({ kind: "link", item })} />}
              <TextAction label={item.retired ? "Reactivate" : "Retire gear"} disabled={write.pending || detail.loading}
                onPress={() => toggle(item)} />
            </View>
            {item.count ? <WorkoutList scope={scope} unit={unit} query={`gearId=${item.id}`} choose={open}
              empty="No linked activities." /> :
              <FeedText className="py-4 text-sm leading-5 text-ink-secondary">
                {item.retired ? "Reactivate this item to link activities." : "Link an activity to see its distance here."}
              </FeedText>}
            <Pressable accessibilityRole="button" onPress={() => show({ kind: "delete", item })}
              className="min-h-12 flex-row items-center justify-center gap-2 border-t border-line active:opacity-60">
              <Ionicons name="trash-outline" size={18} color={colors.dangerText} />
              <FeedText weight="600" className="text-sm text-danger-text">Delete gear</FeedText>
            </Pressable>
          </>}
        </>}
        {screen.kind === "link" && <WorkoutList scope={scope} unit={unit} query="gearId=none"
          message={`Tap a workout to link it to “${screen.item.name}”. Only workouts without gear are listed.`}
          empty="No unassigned workouts. To change an existing assignment, open the workout’s Overview."
          choose={activityId => link(screen.item.id, activityId)} />}
        {screen.kind === "delete" && <>
          <FeedText className="pb-3 text-base leading-6 text-ink">
            Remove “{screen.item.name}” from your library and all linked workouts? The workouts will stay in your history.
          </FeedText>
          <Pressable accessibilityRole="button" onPress={() => remove(screen.item)} disabled={write.pending}
            className="min-h-12 flex-row items-center justify-center gap-2 rounded-full bg-danger-solid active:opacity-60">
            {write.pending && <ActivityIndicator color={colors.onAccent} />}
            <FeedText weight="700" className="text-base text-on-accent">Delete gear</FeedText>
          </Pressable>
          <View className="items-center"><TextAction label="Cancel" disabled={write.pending} onPress={back} /></View>
        </>}
      </ScrollView>
    </ActionModal>
  )
}
