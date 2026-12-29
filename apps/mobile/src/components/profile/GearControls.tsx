import { Ionicons, MaterialCommunityIcons } from "@expo/vector-icons"
import type { GearItem, GearKind } from "@repo/types"
import type { DistanceUnit } from "@repo/units"
import { NewGear } from "@repo/validation"
import { useState } from "react"
import { ActivityIndicator, Pressable, TextInput, View } from "react-native"
import { FeedText } from "@/components/FeedText"
import { type ProfileScope, useProfilePages, type useProfileWrite } from "@/hooks/useProfile"
import { useTheme } from "@/hooks/useTheme"
import { countLabel, distanceLabel } from "@/lib/progress"
import { ChoiceRow, FormMessage, SaveButton } from "./FormControls"
import { ReadFailure } from "./ProfileUI"
import { MoreRows } from "./WorkoutList"

const kinds = [
  { value: "shoes", label: "Shoes" },
  { value: "bike", label: "Bike" },
  { value: "other", label: "Other" },
] as const
const icons = { shoes: "shoe-sneaker", bike: "bike", other: "bag-personal-outline" } as const

export function GearIcon({ kind, retired = false }: { kind: GearKind, retired?: boolean }) {
  const { colors } = useTheme()
  return <MaterialCommunityIcons name={icons[kind]} size={26} color={retired ? colors.inkSecondary : colors.accentText} />
}

export function GearList({ scope, unit, retired, selected, choose }: {
  scope: ProfileScope, unit: DistanceUnit, retired: boolean, selected?: string | null, choose: (item: GearItem) => void
}) {
  const { colors } = useTheme()
  const list = useProfilePages<GearItem>(scope, `profile/gear?retired=${retired ? 1 : 0}`)
  const picking = selected !== undefined
  return (
    <View>
      {list.error && <ReadFailure label="gear" {...list} />}
      {!list.data && list.loading && <ActivityIndicator color={colors.accent} />}
      {list.data?.items.length === 0 && (
        <View className="gap-1 py-5">
          <FeedText weight="700" className="text-lg text-ink">{retired ? "No retired gear" : "No active gear"}</FeedText>
          <FeedText className="text-sm leading-5 text-ink-secondary">
            {retired ? "Retired items keep their activities and total distance." :
              "Add a pair of shoes, a bike or another item to start tracking its distance."}
          </FeedText>
        </View>
      )}
      {list.data?.items.map(item => {
        const checked = selected === item.id
        const label = distanceLabel(item.distance, unit)
        return (
          <Pressable key={item.id} accessibilityRole={picking ? "radio" : "button"}
            accessibilityState={picking ? { checked } : undefined}
            accessibilityLabel={`${item.name}, ${label}, ${countLabel(item.count)}`} onPress={() => choose(item)}
            className="min-h-20 flex-row items-center gap-3 border-t border-line py-3 active:opacity-60">
            <GearIcon kind={item.kind} retired={retired} />
            <View className="flex-1 gap-1">
              <FeedText weight="700" className="text-base tracking-tight text-ink">{item.name}</FeedText>
              <FeedText className="text-sm text-ink-secondary">{label} · {countLabel(item.count)}</FeedText>
            </View>
            <Ionicons name={picking ? checked ? "radio-button-on" : "radio-button-off" : "chevron-forward"}
              color={checked ? colors.accentText : colors.inkMuted} size={picking ? 22 : 17} />
          </Pressable>
        )
      })}
      <MoreRows result={list} />
    </View>
  )
}

type GearFormProps = {
  item?: GearItem, initialKind?: GearKind, assignment?: { activityId: string, previousId: string | null },
  write: ReturnType<typeof useProfileWrite>, saved: (id: string) => void,
}

export function GearForm({ item, initialKind, assignment, write, saved }: GearFormProps) {
  const { colors } = useTheme()
  const [id] = useState(() => item?.id ?? globalThis.expo.uuidv4())
  const [name, setName] = useState(item?.name ?? "")
  const [kind, setKind] = useState<GearKind>(item?.kind ?? initialKind ?? "shoes")
  const draft = NewGear.safeParse({ id, name, kind, assignment })
  const unchanged = item && item.name === name.trim() && item.kind === kind
  async function save() {
    if (!draft.success || unchanged) return
    const result = await write.send<{ id: string }>("profile/gear", item
      ? { id, name: name.trim(), kind, retired: item.retired, revision: item.revision }
      : draft.data, item ? "PUT" : "POST")
    if (result) saved(result.id)
  }
  return (
    <View className="gap-4 pb-2 pt-1">
      <ChoiceRow options={kinds} selected={kind} onChange={value => { write.clearError(); setKind(value) }} />
      <View className="gap-2">
        <FeedText weight="600" className="text-sm text-ink-secondary">Gear name</FeedText>
        <View className="min-h-14 flex-row items-center gap-3 rounded-xl border border-line-strong px-3">
          <GearIcon kind={kind} />
          <TextInput value={name} onChangeText={text => { write.clearError(); setName(text) }} maxLength={60}
            placeholder={kind === "shoes" ? "e.g. Green trail shoes" : kind === "bike" ? "e.g. Road bike" : "e.g. Hiking poles"}
            placeholderTextColor={colors.inkMuted} accessibilityLabel="Gear name" returnKeyType="done"
            editable={!write.pending} className="min-h-12 flex-1 text-base text-ink" />
        </View>
      </View>
      <FeedText className="text-sm leading-5 text-ink-secondary">
        {assignment ? assignment.previousId ? "This will replace the gear on this workout. The previous item stays in your library."
          : "This workout will count toward the new item’s distance."
          : item ? "Changes apply to all linked activities." : "Link existing workouts or choose this item in a workout’s Overview. Your gear is private."}
      </FeedText>
      <FormMessage message={write.error || (name && !draft.success ? "Enter a name without control characters." : "")} />
      <SaveButton label={item ? "Save changes" : assignment ? "Add and use gear" : "Add gear"} onPress={save}
        disabled={!draft.success || unchanged} pending={write.pending} />
    </View>
  )
}
