import { Ionicons } from "@expo/vector-icons"
import { MAX_SEGMENT_METRES, MIN_SEGMENT_METRES, type SegmentTrack } from "@repo/types"
import { type DistanceUnit, distanceUnitLabel, distanceToMeters } from "@repo/units"
import { type ReactNode, useRef, useState } from "react"
import { ActivityIndicator, type GestureResponderEvent, Pressable, ScrollView, TextInput, View } from "react-native"
import { FeedText } from "@/components/FeedText"
import { type ProfileScope, useProfileData, type useProfileWrite } from "@/hooks/useProfile"
import { useTheme } from "@/hooks/useTheme"
import { distanceLabel } from "@/lib/progress"
import { moveBoundary, type Range, segmentInput, segmentMetres, segmentRange, selectedTrace } from "@/lib/segments"
import { FormMessage, SaveButton } from "./FormControls"
import { ReadFailure } from "./ProfileUI"
import { SegmentTrace } from "./SegmentTrace"

type EditorProps = {
  activityId: string, unit: DistanceUnit, write: ReturnType<typeof useProfileWrite>, saved: () => void,
}

function RangeBar({ bounds, selection, onChange }: {
  bounds: Range, selection: Range, onChange: (value: Range) => void
}) {
  const [width, setWidth] = useState(1)
  const dragging = useRef<keyof Range | null>(null)
  const span = bounds.to - bounds.from
  const position = (value: number) => (value - bounds.from) / span * width
  const left = position(selection.from)
  const right = position(selection.to)
  function move(event: GestureResponderEvent) {
    const x = event.nativeEvent.locationX
    if (!Number.isFinite(x)) return
    dragging.current ??= Math.abs(x - left) <= Math.abs(x - right) ? "from" : "to"
    onChange(moveBoundary(bounds, selection, dragging.current, bounds.from + span * x / width))
  }
  return (
    <View className="mx-3 h-12 justify-center" aria-hidden onLayout={event => setWidth(Math.max(1, event.nativeEvent.layout.width))}
      onStartShouldSetResponder={() => true} onResponderGrant={move} onResponderMove={move}
      onResponderRelease={() => { dragging.current = null }} onResponderTerminate={() => { dragging.current = null }}>
      <View pointerEvents="none" className="h-1.5 justify-center rounded-full bg-line-strong">
        <View className="absolute h-1.5 rounded-full bg-accent" style={{ left, width: right - left }} />
        <View className="absolute size-6 rounded-full border-[3px] border-accent bg-surface" style={{ left: left - 12 }} />
        <View className="absolute size-6 rounded-full border-2 border-surface bg-ink" style={{ left: right - 12 }} />
      </View>
    </View>
  )
}

function SectionForm({ activityId, track, unit, write, saved, name, setName, children }: EditorProps & {
  track: SegmentTrack, name: string, setName: (value: string) => void, children: ReactNode
}) {
  const { colors } = useTheme()
  const bounds = segmentRange(track)
  const initial = { from: bounds.from, to: Math.min(bounds.to, bounds.from + distanceToMeters(1, unit)) }
  const [from, setFrom] = useState(() => segmentInput(initial.from, unit))
  const [to, setTo] = useState(() => segmentInput(initial.to, unit))
  const start = segmentMetres(from, unit)
  const finish = segmentMetres(to, unit)
  const selection = start !== null && finish !== null && start >= bounds.from && finish <= bounds.to &&
    finish - start >= MIN_SEGMENT_METRES && finish - start <= MAX_SEGMENT_METRES ? { from: start, to: finish } : null
  const [lastValid, setLastValid] = useState(initial)
  const display = selection ?? lastValid
  const suffix = distanceUnitLabel(unit)
  const label = (metres: number) => `${segmentInput(metres, unit)} ${suffix}`
  function drag(range: Range) {
    setLastValid(range)
    setFrom(segmentInput(range.from, unit))
    setTo(segmentInput(range.to, unit))
    write.clearError()
  }
  async function save() {
    if (!selection || !name.trim()) return
    const result = await write.send("profile/segments", {
      activityId, name: name.trim(), startDistance: selection.from, endDistance: selection.to,
    }, "POST")
    if (result) saved()
  }
  return (
    <>
      <ScrollView keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}
        pointerEvents={write.pending ? "none" : "auto"} contentContainerStyle={{ gap: 12, paddingBottom: 10 }}>
        {children}
        <SegmentTrace trace={track.trace} highlight={selectedTrace(track, display)} />
        <View>
          <View className="flex-row flex-wrap items-center justify-between gap-x-2">
            <FeedText weight="700" className="text-lg tracking-tight text-ink">
              {selection ? distanceLabel(selection.to - selection.from, unit) : "Adjust the range"}
            </FeedText>
            <FeedText className="text-xs text-ink-secondary">{label(bounds.from)} – {label(bounds.to)}</FeedText>
          </View>
          <RangeBar bounds={bounds} selection={display} onChange={drag} />
          <View className="flex-row gap-3">
            {(["Start", "Finish"] as const).map((text, i) => (
              <View key={text} className="flex-1 gap-1">
                <FeedText weight="600" className="text-sm text-ink-secondary">{text} ({suffix})</FeedText>
                <TextInput value={i ? to : from} accessibilityLabel={`${text} in ${suffix}`} keyboardType="decimal-pad"
                  maxLength={12} editable={!write.pending} selectTextOnFocus
                  className="min-h-12 rounded-xl border border-line-strong px-3 text-base text-ink"
                  onChangeText={value => {
                    if (selection) setLastValid(selection)
                    if (i) setTo(value)
                    else setFrom(value)
                    write.clearError()
                  }} />
              </View>
            ))}
          </View>
        </View>
        <FeedText className={selection ? "text-sm text-ink-secondary" : "text-sm text-danger-text"}>
          {selection ? "Drag the markers or enter distances from the start of the workout." :
            `Choose ${label(MIN_SEGMENT_METRES)} to ${label(MAX_SEGMENT_METRES)} within this part of your workout.`}
        </FeedText>
        <View className="gap-1">
          <FeedText weight="600" className="text-sm text-ink-secondary">Segment name</FeedText>
          <TextInput value={name} placeholder="e.g. Riverside climb" accessibilityLabel="Segment name" maxLength={60}
            placeholderTextColor={colors.inkMuted} editable={!write.pending} returnKeyType="done"
            onChangeText={value => { write.clearError(); setName(value) }}
            className="min-h-12 rounded-xl border border-line-strong px-3 text-base text-ink" />
        </View>
        <FeedText className="text-sm leading-5 text-ink-secondary">
          Only you can see this segment. Deleting the source workout also removes the segment.
        </FeedText>
      </ScrollView>
      <View className="gap-2 border-t border-line pt-3">
        <FormMessage message={write.error} />
        <SaveButton label="Save segment" disabled={!selection || !name.trim()} pending={write.pending} onPress={save} />
      </View>
    </>
  )
}

export function SegmentEditor({ scope, ...props }: EditorProps & { scope: ProfileScope }) {
  const { colors } = useTheme()
  const [part, setPart] = useState(0)
  const [name, setName] = useState("")
  const result = useProfileData<SegmentTrack>(scope, `profile/segments/track?activityId=${props.activityId}&part=${part}`)
  const track = result.data
  if (!track) return result.error ? <ReadFailure label="the route" {...result} /> : <ActivityIndicator color={colors.accent} />
  return (
    <SectionForm key={`${track.part}/${props.unit}`} {...props} track={track} name={name} setName={setName}>
      {result.error && <ReadFailure label="the route" {...result} />}
      <FeedText weight="600" numberOfLines={2} className="text-base text-ink">{track.title}</FeedText>
      {track.total > 1 && (
        <View>
          <FeedText className="text-sm text-ink-secondary">Pauses or GPS gaps split this route into continuous parts.</FeedText>
          <View className="flex-row items-center justify-between">
            {([-1, 1] as const).map(step => {
              const disabled = part + step < 0 || part + step >= track.total
              return (
                <Pressable key={step} accessibilityRole="button" disabled={disabled} accessibilityState={{ disabled }}
                  accessibilityLabel={step < 0 ? "Previous part" : "Next part"}
                  onPress={() => { props.write.clearError(); setPart(part + step) }} className="size-11 items-center justify-center active:opacity-60">
                  <Ionicons name={step < 0 ? "chevron-back" : "chevron-forward"} size={20} color={disabled ? colors.inkDisabled : colors.ink} />
                </Pressable>
              )
            })}
            <View pointerEvents="none" className="absolute inset-x-12 items-center">
              <FeedText weight="600" className="text-sm text-ink">Part {part + 1} of {track.total}</FeedText>
            </View>
          </View>
        </View>
      )}
    </SectionForm>
  )
}
