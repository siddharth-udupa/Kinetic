import { routeEditError, toggleReturn, type PathDraft, type PathResult } from "@repo/validation"
import { useState } from "react"
import { Pressable, ScrollView, Text, View } from "react-native"
import { Tool, useDistance } from "./Controls"
import WaypointBadge, { pointLabel } from "./WaypointBadge"

export default function PointsSheet({ draft, result, initial, close, clear, edit, position, coordinates }: {
  draft: PathDraft
  result?: PathResult
  initial: number
  close: () => void
  clear: () => void
  edit: (next: PathDraft) => string | undefined
  position: (mode: "move" | "insert", index: number) => void
  coordinates: () => void
}) {
  const distance = useDistance()
  const [selected, select] = useState(initial)
  const [error, setError] = useState<string>()
  const { points, closed } = draft
  const full = points.length + Number(closed) >= 20
  const toggled = toggleReturn(draft)

  function update(next: PathDraft, selection: number) {
    const reason = edit(next)
    setError(reason)
    if (!reason) select(selection)
  }

  function reorder(index: number, delta: number) {
    const next = [...points]
    next.splice(index + delta, 0, ...next.splice(index, 1))
    update({ ...draft, points: next }, index + delta)
  }

  return <>
    <View className="flex-row items-center justify-between border-b border-line">
      <Pressable onPress={coordinates} className="py-3">
        <Text className="font-semibold text-accent-text">Coordinates</Text>
      </Pressable>
      <Pressable onPress={clear} disabled={!points.length} className="py-3 disabled:opacity-30">
        <Text className="font-semibold text-danger-text">Clear all</Text>
      </Pressable>
    </View>
    <ScrollView contentOffset={{ x: 0, y: Math.max(0, initial - 1) * 53 }}>
      {points.map((point, index) => {
        const label = pointLabel(index, points.length, closed)
        const selectedRow = selected === index
        return <View key={point.id ?? index} className="border-b border-line">
          <Pressable accessibilityRole="button" accessibilityState={{ expanded: selectedRow }}
            onPress={() => { setError(undefined); select(selectedRow ? -1 : index) }}
            className={`min-h-[52px] flex-row items-center gap-2 rounded-xl pr-3 ${selectedRow ? "bg-accent-soft" : ""}`}>
            <WaypointBadge index={index} count={points.length} closed={closed} />
            <Text className="flex-1 font-semibold text-ink">{label}</Text>
            {result && <Text className="text-xs tabular-nums text-ink-secondary">
              {distance(result.legs.slice(0, index).reduce((sum, leg) => sum + leg.distance, 0))}
            </Text>}
          </Pressable>
          {selectedRow && <View className="flex-row flex-wrap items-center justify-between py-1">
            <Pressable className="p-2.5" onPress={() => position("move", index)}>
              <Text className="font-semibold text-accent-text">{!index && closed ? "Move finish" : "Move"}</Text>
            </Pressable>
            <Pressable className="p-2.5 disabled:opacity-30" disabled={full} onPress={() => position("insert", index)}>
              <Text className="font-semibold text-accent-text">Insert after</Text>
            </Pressable>
            <Tool icon="arrow-up" label={`Move ${label} up`} disabled={!index} onPress={() => reorder(index, -1)} />
            <Tool icon="arrow-down" label={`Move ${label} down`} disabled={index === points.length - 1} onPress={() => reorder(index, 1)} />
            <Tool icon="trash-outline" label={`Remove ${label}`} danger onPress={() => {
              update({ ...draft, points: points.filter((_, i) => i !== index), closed: closed && points.length > 2 }, -1)
            }} />
          </View>}
        </View>
      })}
    </ScrollView>
    {error && <Text accessibilityRole="alert" className="pt-2 text-sm text-danger-text">{error}</Text>}
    <Pressable disabled={!closed && (points.length < 2 || !!routeEditError(toggled))} className="items-center pt-4 pb-2 disabled:opacity-30"
      onPress={() => { edit(toggled); close() }}>
      <Text className="font-semibold text-accent-text">{closed ? "Reopen route" : "Return to start"}</Text>
    </Pressable>
  </>
}
