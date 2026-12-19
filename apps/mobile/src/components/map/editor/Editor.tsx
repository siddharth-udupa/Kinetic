import { Ionicons } from "@expo/vector-icons"
import type { CameraRef } from "@maplibre/maplibre-react-native"
import { decodePolyline } from "@repo/gpx"
import { activityFor, applyNearby, estimatedSeconds, nearbyPrompt, WaypointSchema, type PathResult } from "@repo/validation"
import { useNavigation, useRouter } from "expo-router"
import { usePreventRemove } from "expo-router/react-navigation"
import { useEffect, useMemo, useRef, useState } from "react"
import { ActivityIndicator, Pressable, ScrollView, Text, TextInput, View } from "react-native"
import { useReducedMotion } from "react-native-reanimated"
import { useSafeAreaInsets } from "react-native-safe-area-context"
import { useTheme } from "@/hooks/useTheme"
import { RouteError, routeRequest, type SavedRoute } from "@/lib/routes"
import MapView, { routeBounds } from "../Map"
import { useRouteSession } from "../RouteSession"
import TileProviderPicker from "../TileProviderPicker"
import ActionModal from "@/components/ui/ActionModal"
import { Tool, useRouteUnits } from "./Controls"
import PointsSheet from "./PointsSheet"
import { pointLabel } from "./WaypointBadge"
import { useDraft } from "./useDraft"

type Panel = "activity" | "points" | "save" | "coordinates" | "clear" | "legs"
const padding = { left: 42, right: 42, top: 86, bottom: 45 }

function boundsFor(result: PathResult) {
  return routeBounds(result.legs.flatMap(leg => decodePolyline(leg.shape)))
}

export default function Editor({ saved }: { saved?: SavedRoute }) {
  const { colors } = useTheme()
  const session = useRouteSession()
  const { distance, unit } = useRouteUnits()
  const router = useRouter()
  const navigation = useNavigation()
  const reduced = useReducedMotion()
  const insets = useSafeAreaInsets()
  const [discard, setDiscard] = useState<() => void>()
  const [coordinateError, setCoordinateError] = useState(false)
  const camera = useRef<CameraRef>(null)
  const [initialView] = useState(() => {
    const bounds = saved && boundsFor(saved.snapshot.result)
    return bounds ? { bounds, padding } : session.camera.current ?? undefined
  })
  const [panel, open] = useState<Panel>()
  const [selected, select] = useState(-1)
  const [legs, setLegs] = useState<number[]>([])
  const [coordinates, setCoordinates] = useState("")
  const [name, setName] = useState(saved?.name ?? "")
  const [saving, setSaving] = useState(false)
  const submitting = useRef(false)
  const [done, setDone] = useState(false)
  const [copyId, setCopyId] = useState<string>()
  const [tileError, setTileError] = useState(false)
  const [createId] = useState(() => globalThis.expo.uuidv4())
  const state = useDraft(saved)
  const { draft, preview, pins, activity, mode, choose, message, tell } = state
  const { closed, points } = draft
  const { previous, result, error, suggestion } = preview
  const changeProfile = (error || suggestion) && activityFor(draft) !== activity
  const routes = useMemo(() => previous?.legs.map(({ shape }, i) => ({
    id: String(i), polyline: shape,
  })), [previous])
  const dirty = state.dirty || name !== (saved?.name ?? "")
  const editing = mode === "edit"
  const placing = mode === "move" || mode === "insert"
  const pending = !result && points.length >= 2
  const full = points.length + Number(closed) >= 20

  usePreventRemove(!done && (dirty || saving), ({ data }) => {
    if (!saving) setDiscard(() => () => navigation.dispatch(data.action))
  })

  useEffect(() => {
    if (done) router.dismissTo("/routes")
  }, [done, router])

  const close = () => open(undefined)
  function showPoints(index = -1) {
    select(index)
    open("points")
  }

  function selectLegs(indices: number[]) {
    if (full) return showPoints()
    if (indices.length === 1) return choose("insert", indices[0])
    setLegs(indices)
    open("legs")
  }

  function fit() {
    const bounds = result ? boundsFor(result) : routeBounds(points)
    if (bounds) camera.current?.fitBounds(bounds, { padding, duration: reduced ? 0 : 280, easing: "ease" })
  }

  function moveToRoad() {
    if (!suggestion || state.edit(applyNearby(draft, suggestion))) return
    const bounds = routeBounds(suggestion.nearby, 0.001)
    if (bounds) camera.current?.fitBounds(bounds, { padding, duration: reduced ? 0 : 280, easing: "ease" })
  }

  function enterCoordinates() {
    const pair = coordinates.split(",").map(s => s.trim() ? Number(s) : Number.NaN)
    const point = WaypointSchema.safeParse({ lat: pair[0], lng: pair[1] })
    if (!point.success || pair.length !== 2) return setCoordinateError(true)
    state.pick(point.data)
    setCoordinates("")
    close()
    camera.current?.easeTo({ center: [point.data.lng, point.data.lat], duration: reduced ? 0 : 250 })
  }

  async function save() {
    if (!result || !name.trim() || submitting.current) return
    submitting.current = true
    setSaving(true)
    tell("")
    try {
      await routeRequest("", {
        method: "POST",
        body: {
          id: copyId ?? saved?.id ?? createId,
          revision: copyId ? 0 : saved?.revision ?? 0,
          name: name.trim(), snapshot: { version: 1, activity, draft, result },
        },
      })
      session.libraryVersion.current++
      setDone(true)
    } catch (err) {
      if (err instanceof RouteError && err.result) preview.accept(err.result)
      else if (err instanceof RouteError && err.status === 409) setCopyId(globalThis.expo.uuidv4())
      tell((err as Error).message)
      submitting.current = false
      setSaving(false)
      close()
    }
  }

  const instruction = tileError ? "Map unavailable. Choose another map style."
    : mode === "move" ? "Tap the new position for this point."
      : mode === "insert" ? "Tap the road where the route should pass."
        : changeProfile ? `Try these points with ${activity === "ride" ? "cycling" : "running"} directions?`
          : suggestion ? nearbyPrompt(draft, suggestion, unit === "imperial")
            : error ? error
              : pending ? "Finding a road…"
                : closed ? "Drag the joined pin to separate the finish."
                  : result && activityFor(draft) !== activity
                    ? `Route unchanged. The next edit uses ${activity === "run" ? "running" : "cycling"} directions.`
                    : editing && points.length === 1 ? "Drag the start pin to move it. Choose Add to set your finish."
                      : editing && full ? "Tap a pin for options or drag it to move it."
                        : editing ? "Tap or drag a pin. Tap the route to insert a point."
                          : full ? "20 points reached. Remove a point to add another."
                            : !points.length ? "Tap a road to set your start."
                              : points.length === 1 ? "Tap another road to set your finish."
                                : "Tap a road to extend the route. Choose Edit to move pins."

  function dialog() {
    if (discard) return <ActionModal visible title="Discard changes?" icon="warning-outline" iconVariant="warning"
      description="You'll lose your unsaved route edits." onClose={() => setDiscard(undefined)}
      secondaryText="Keep editing" onSecondaryPress={() => setDiscard(undefined)}
      primaryText="Discard" primaryVariant="destructive" onPrimaryPress={() => {
        setDiscard(undefined)
        discard()
      }} />
    if (panel === "clear") return <ActionModal visible title="Clear all points?" icon="trash-outline" iconVariant="danger"
      description="You can undo this change." onClose={() => open("points")}
      secondaryText="Cancel" onSecondaryPress={() => open("points")}
      primaryText="Clear" primaryVariant="destructive" onPrimaryPress={() => {
        state.edit({ ...draft, points: [], closed: false })
        close()
      }} />
    if (panel === "activity") return <ActionModal visible presentation="sheet" title="Activity" onClose={close}>
      {(["ride", "run"] as const).map(value => <Pressable key={value} accessibilityRole="radio"
        accessibilityState={{ checked: activity === value }}
        className="min-h-14 flex-row items-center gap-3 border-t border-line"
        onPress={() => { state.setActivity(value); close() }}>
        <Ionicons name={value === "ride" ? "bicycle" : "footsteps-outline"} color={colors.ink} size={21} />
        <Text className="flex-1 font-semibold text-ink">{value === "ride" ? "Ride" : "Run"}</Text>
        {activity === value && <Ionicons name="checkmark" size={21} color={colors.accentText} />}
      </Pressable>)}
    </ActionModal>
    if (panel === "legs") return <ActionModal visible presentation="sheet" title="Choose a leg to reshape" onClose={close}>
      <ScrollView>
        {legs.map(i => {
          const start = i === 0 ? "Start" : pointLabel(i, points.length, closed)
          const end = i + 1 === points.length ? "Finish" : pointLabel(i + 1, points.length, closed)
          return <Pressable key={i} accessibilityRole="button"
            className="min-h-14 justify-center border-t border-line active:bg-surface-muted"
            onPress={() => { choose("insert", i); close() }}>
            <Text className="font-semibold text-ink">{start} to {end}</Text>
          </Pressable>
        })}
      </ScrollView>
    </ActionModal>
    if (panel === "points") return <ActionModal visible presentation="sheet" title={`Waypoints (${points.length})`} onClose={close}>
      <PointsSheet draft={draft} result={result} initial={selected} close={close}
        edit={state.edit} position={(tool, i) => { choose(tool, i); close() }}
        clear={() => open("clear")} coordinates={() => { setCoordinateError(false); open("coordinates") }} />
    </ActionModal>
    if (panel === "coordinates") return <ActionModal visible title="Coordinates" onClose={close}
      description={<>
        <Text className="mb-2 text-sm text-ink-secondary">Latitude, longitude</Text>
        <TextInput autoFocus value={coordinates} onChangeText={value => { setCoordinates(value); setCoordinateError(false) }}
          accessibilityLabel="Latitude, longitude" placeholder="12.9716, 77.5946"
          placeholderTextColor={colors.inkMuted} onSubmitEditing={enterCoordinates}
          className="rounded-xl border border-line-strong p-3 text-base text-ink" />
        {coordinateError && <Text accessibilityRole="alert" className="mt-2 text-sm text-danger-text">
          Enter a valid latitude and longitude separated by a comma.
        </Text>}
      </>} primaryText="Place point" onPrimaryPress={enterCoordinates} />
    if (panel === "save") return <ActionModal visible title={copyId ? "Save a copy" : "Save route"}
      onClose={saving ? undefined : close}
      primaryButton={{ label: copyId ? "Save a copy" : "Save route", onPress: save, disabled: !name.trim(), isLoading: saving }}
      description={<>
        <TextInput autoFocus value={name} editable={!saving} maxLength={100} onChangeText={setName}
          accessibilityLabel="Route name" placeholder={activity === "ride" ? "Morning ride" : "Morning run"}
          placeholderTextColor={colors.inkMuted} onSubmitEditing={save} returnKeyType="done"
          className="rounded-xl border border-line-strong p-3 text-base text-ink" />
        <Text className="mt-3 text-sm text-ink-secondary">Only you can see this route.</Text>
      </>} />
    return null
  }

  return <View className="flex-1 bg-surface" style={{
    paddingTop: insets.top + 8, paddingBottom: insets.bottom + 16,
    paddingLeft: insets.left, paddingRight: insets.right
  }}>
    <View className="flex-row items-center gap-2 px-3 pb-2">
      <Tool icon="arrow-back" label="Back" onPress={() => router.canGoBack() ? router.back() : router.replace("/routes")} />
      <Text numberOfLines={1} className="flex-1 text-base font-bold text-ink">{saved?.name ?? "New route"}</Text>
      <Pressable accessibilityRole="button" accessibilityLabel={`Activity, ${activity}`} onPress={() => open("activity")}
        style={{ minHeight: 44 }} className="flex-row items-center gap-2 rounded-xl bg-surface-muted px-3 active:opacity-75">
        <Ionicons name={activity === "ride" ? "bicycle" : "footsteps-outline"} color={colors.ink} size={18} />
        <Text className="font-semibold text-ink">{activity === "ride" ? "Ride" : "Run"}</Text>
        <Ionicons name="chevron-down" color={colors.inkMuted} size={14} />
      </Pressable>
    </View>
    <View className="flex-1 overflow-hidden">
      <MapView providerId={session.providerId} routes={routes} mapRef={state.map}
        isPicking={!editing && !tileError} onPickLocation={state.pick}
        editor={{
          camera, initialView, points: pins, closed, pending, reset: state.reset,
          onSelect: mode === "add" ? undefined : mode === "move" ? i => state.pick(pins[i]) : showPoints,
          onMove: editing ? state.move : undefined,
          onMapError: setTileError,
          onLegs: result && editing ? selectLegs : undefined,
        }} />
      <TileProviderPicker currentProviderId={session.providerId} onSelectProvider={session.selectProvider}
        triggerStyle={{ minHeight: 44 }} />
    </View>

    <View className="border-t border-line px-4 pt-3">
      <View className="flex-row items-center justify-between">
        <View className="flex-1">
          <View className="flex-row flex-wrap items-baseline gap-x-2">
            <Text className="text-2xl font-bold tabular-nums text-ink">{previous ? distance(previous.distance) : "—"}</Text>
            <Text className="text-sm tabular-nums text-ink-secondary">{previous
              ? pending ? "Previous route" : `${Math.ceil(estimatedSeconds(activity, draft, previous) / 60)} min est.`
              : "Distance"}</Text>
          </View>
        </View>
        <Pressable accessibilityRole="button" onPress={() => showPoints()} style={{ minHeight: 44 }} className="flex-row items-center gap-2 rounded-xl bg-surface-muted px-3">
          <Text className="font-semibold text-ink">Points ({points.length})</Text>
          <Ionicons name="chevron-up" size={16} color={colors.inkSecondary} />
        </Pressable>
      </View>
      <View style={{ minHeight: 44 }} className="flex-row items-center gap-2 py-1">
        {pending && !error && !suggestion && <ActivityIndicator size="small" color={colors.accent} />}
        <Text accessibilityLiveRegion="polite" className={`flex-1 text-sm leading-5 ${error || message || tileError ? "text-danger-text" : "text-ink-secondary"}`}>
          {message || instruction}
        </Text>
        {placing ? <Pressable onPress={() => choose("edit")} hitSlop={8}>
          <Text className="font-bold text-accent-text">Cancel</Text>
        </Pressable> : suggestion && !changeProfile && !message && !tileError ? <Pressable accessibilityRole="button" onPress={moveToRoad} className="min-h-11 justify-center">
          <Text className="font-bold text-accent-text">{suggestion.nearby.length === 1 ? "Move pin" : "Move pins"}</Text>
        </Pressable> : (error || changeProfile) && <Pressable accessibilityRole="button"
          onPress={() => changeProfile ? state.edit(draft) : preview.retry()} className="min-h-11 justify-center">
          <Text className="font-bold text-accent-text">Retry</Text>
        </Pressable>}
      </View>
      <View className="flex-row items-center gap-1 border-t border-line py-2">
        {closed ? <Tool icon="return-up-back-outline" label="Reopen route" caption="Reopen"
          onPress={() => { state.edit({ ...draft, closed: false }); choose("add") }} />
          : <Tool icon="add-circle-outline" label="Add points" caption="Add" active={mode === "add"} onPress={() => choose("add")} />}
        <Tool icon="create-outline" label="Edit points and route" caption="Edit" active={editing}
          disabled={!points.length} onPress={() => choose("edit")} />
        <Tool icon="arrow-undo-outline" label="Undo" caption="Undo" disabled={!state.canUndo} onPress={() => state.history(false)} />
        <Tool icon="arrow-redo-outline" label="Redo" caption="Redo" disabled={!state.canRedo} onPress={() => state.history(true)} />
        <Tool icon="expand-outline" label="Fit route" caption="Fit" disabled={!points.length} onPress={fit} />
      </View>
      <View className="flex-row gap-3 pt-1">
        <Pressable accessibilityRole="button" onPress={() => router.dismissTo("/routes")} style={{ minHeight: 50 }}
          className="flex-1 flex-row items-center justify-center gap-2 rounded-2xl border border-line-strong active:bg-surface-muted">
          <Ionicons name="bookmarks-outline" size={18} color={colors.ink} />
          <Text className="text-base font-bold text-ink">My routes</Text>
        </Pressable>
        <Pressable accessibilityRole="button" disabled={!result || saving} onPress={() => open("save")}
          style={{ minHeight: 50, opacity: !result || saving ? 0.45 : 1 }}
          className="flex-1 items-center justify-center rounded-2xl bg-accent active:opacity-80">
          <Text className="text-base font-bold text-on-accent">{copyId ? "Save copy" : "Save"}</Text>
        </Pressable>
      </View>
    </View>
    {dialog()}
  </View>
}
