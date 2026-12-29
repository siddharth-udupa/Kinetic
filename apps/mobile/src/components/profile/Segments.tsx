import { Ionicons } from "@expo/vector-icons"
import type { PersonalSegment, ProfileHistory } from "@repo/types"
import type { DistanceUnit } from "@repo/units"
import { useIsFocused, useRouter } from "expo-router"
import { useState } from "react"
import { ActivityIndicator, Keyboard, Pressable, ScrollView, View } from "react-native"
import { FeedText } from "@/components/FeedText"
import { feedSport } from "@/components/feedSport"
import { ActionModal } from "@/components/ui/ActionModal"
import { type ProfileScope, useProfilePages, useProfileWrite } from "@/hooks/useProfile"
import { useTheme } from "@/hooks/useTheme"
import { distanceLabel } from "@/lib/progress"
import { useAthlete } from "./AthleteProvider"
import { FormMessage, SaveButton } from "./FormControls"
import { ReadFailure, TextAction } from "./ProfileUI"
import { SegmentEditor } from "./SegmentEditor"
import { MoreRows, SegmentResults, SegmentRow } from "./SegmentResults"

type Screen = { kind: "list" } | { kind: "choose" } | { kind: "create", id: string }
  | { kind: "results" | "delete", item: PersonalSegment }

function ChooseWorkout({ scope, unit, choose }: {
  scope: ProfileScope, unit: DistanceUnit, choose: (id: string) => void
}) {
  const { colors } = useTheme()
  const result = useProfilePages<ProfileHistory["items"][number]>(scope, "profile/activities?segmentReady=1")
  return (
    <View className="gap-2">
      <FeedText className="pb-2 text-sm leading-5 text-ink-secondary">
        Choose a workout with at least 200 m of continuous, timed GPS. Manual entries and older saves are excluded.
      </FeedText>
      {result.error && <ReadFailure label="eligible workouts" {...result} />}
      {result.loading && !result.data && <ActivityIndicator color={colors.accent} />}
      {result.data?.items.length === 0 && <FeedText weight="600" className="pb-5 text-base leading-6 text-ink">
        Record a new activity or import a timed GPX file to get started.
      </FeedText>}
      {result.data?.items.map(row => (
        <Pressable key={row.id} accessibilityRole="button" onPress={() => choose(row.id)}
          className="flex-row items-center gap-3 border-t border-line py-3 active:opacity-60">
          <View className="flex-1 gap-1">
            <FeedText weight="600" className="text-base text-ink">{row.title}</FeedText>
            <FeedText className="text-sm text-ink-secondary">
              {feedSport(row.type).label} · {distanceLabel(row.distance, unit)} · {row.uploadDate && "Uploaded "}
              {new Date(`${row.started.slice(0, 23)}Z`).toLocaleDateString("en", { day: "numeric", month: "short", year: "numeric" })}
            </FeedText>
          </View>
          <Ionicons name="chevron-forward" color={colors.inkMuted} size={17} />
        </Pressable>
      ))}
      <MoreRows result={result} />
    </View>
  )
}

// More opens the library in a sheet. The workout's Segments tab shows its
// matching rows inline and shares the same editor and comparison screens.
export function Segments({ activityId, unit, close }: { unit: DistanceUnit } & (
  { activityId: string, close?: never } | { close: () => void, activityId?: never }
)) {
  const { colors } = useTheme()
  const router = useRouter()
  const focused = useIsFocused()
  const { segmentScope, refreshSegments } = useAthlete()
  const scope = { ...segmentScope, active: focused }
  const [screen, setScreen] = useState<Screen>({ kind: "list" })
  const [notice, setNotice] = useState("")
  const write = useProfileWrite(scope.userId, refreshSegments)
  const results = useProfilePages<PersonalSegment>({ ...scope, active: focused && screen.kind === "list" },
    activityId ? `profile/segments?activityId=${activityId}` : "profile/segments")
  const { data } = results
  function show(next: Screen, message = "") {
    Keyboard.dismiss()
    write.clearError()
    setNotice(message)
    setScreen(next)
  }
  function back() {
    if (write.pending) return
    if (screen.kind === "list") close?.()
    else if (screen.kind === "delete") show({ kind: "results", item: screen.item })
    else if (screen.kind === "create" && !activityId) show({ kind: "choose" })
    else show({ kind: "list" })
  }
  async function remove(id: string) {
    if (await write.send("profile/segments", { id }, "DELETE")) show({ kind: "list" }, "Segment deleted. Your workouts are unchanged.")
  }
  function open(id: string) {
    show({ kind: "list" })
    close?.()
    router.push({ pathname: "/activities/[id]", params: { id, tab: "segments" } })
  }
  const list = (
    <View className="gap-2 py-2">
      <View className="flex-row flex-wrap items-center justify-between gap-x-2">
        <View className="flex-row items-center gap-2">
          <Ionicons name="lock-closed-outline" size={16} color={colors.inkSecondary} />
          <FeedText weight="600" className="text-sm text-ink-secondary">{activityId ? "Your segment times" : "Only you"}</FeedText>
        </View>
        {!!data?.items.length && <TextAction label="New segment" onPress={() =>
          show(activityId ? { kind: "create", id: activityId } : { kind: "choose" })} />}
      </View>
      {!!notice && <FeedText accessibilityLiveRegion="polite" className="text-sm text-ink-secondary">{notice}</FeedText>}
      {results.error && <ReadFailure label="your segments" {...results} />}
      {results.loading && !data && <ActivityIndicator color={colors.accent} />}
      {data && !data.items.length && <View className="gap-3 pb-2 pt-1">
        <FeedText weight="700" className="text-xl tracking-tight text-ink">
          {activityId ? "No matching segments" : "Compare a stretch you repeat"}
        </FeedText>
        <FeedText className="text-sm leading-5 text-ink-secondary">
          {activityId ? "Mark a hill, straight or loop on this workout to start comparing your times." :
            "Mark a section of a GPS workout. We’ll find your best pass each time you follow it in the same direction and sport."}
        </FeedText>
        <SaveButton label="Create segment" onPress={() =>
          show(activityId ? { kind: "create", id: activityId } : { kind: "choose" })} />
      </View>}
      {data?.items.map(item => <SegmentRow key={item.id} item={item} unit={unit} open={() => show({ kind: "results", item })} />)}
      <MoreRows result={results} />
    </View>
  )
  if (activityId && screen.kind === "list") return list
  if (screen.kind === "create") return (
    <ActionModal presentation="sheet" title="New segment" visible={focused} onClose={back}>
      {!activityId && <TextAction label="Change activity" onPress={back} disabled={write.pending} />}
      <SegmentEditor activityId={screen.id} unit={unit} scope={scope} write={write}
        saved={() => show({ kind: "list" }, "Segment saved.")} />
    </ActionModal>
  )
  const title = screen.kind === "list" ? "Segments" : screen.kind === "choose" ? "Choose an activity" :
    screen.kind === "delete" ? "Delete segment?" : screen.item.name
  return (
    <ActionModal presentation="sheet" title={title} visible={focused} onClose={back}>
      <ScrollView key={screen.kind === "delete" ? "results" : screen.kind} keyboardShouldPersistTaps="handled"
        pointerEvents={write.pending ? "none" : "auto"} showsVerticalScrollIndicator={false}
        contentContainerStyle={{ paddingBottom: 6 }}>
        {!activityId && screen.kind !== "list" && screen.kind !== "delete" &&
          <TextAction label="Back to segments" onPress={back} />}
        {screen.kind === "list" && list}
        {screen.kind === "choose" && <ChooseWorkout scope={scope} unit={unit} choose={id => show({ kind: "create", id })} />}
        {(screen.kind === "results" || screen.kind === "delete") &&
          <SegmentResults scope={scope} segment={screen.item} activityId={activityId} unit={unit}
            confirming={screen.kind === "delete"} open={open} remove={() => show({ kind: "delete", item: screen.item })} />}
        {screen.kind === "delete" && <View className="gap-3 pt-1">
          <FeedText className="text-base leading-6 text-ink">
            Delete “{screen.item.name}” and its comparison times? Your activities will stay in your history.
          </FeedText>
          <FormMessage message={write.error} />
          <Pressable accessibilityRole="button" onPress={() => remove(screen.item.id)} disabled={write.pending}
            className="min-h-12 flex-row items-center justify-center gap-2 rounded-full bg-danger-solid active:opacity-60">
            {write.pending && <ActivityIndicator color={colors.onAccent} />}
            <FeedText weight="700" className="text-base text-on-accent">Delete segment</FeedText>
          </Pressable>
          <View className="items-center"><TextAction label="Cancel" disabled={write.pending} onPress={back} /></View>
        </View>}
      </ScrollView>
    </ActionModal>
  )
}
