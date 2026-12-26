import { Ionicons } from "@expo/vector-icons"
import type { CameraRef } from "@maplibre/maplibre-react-native"
import { decodePolyline } from "@repo/gpx"
import { activityFor, applyNearby, estimatedSeconds, nearbyPrompt, WaypointSchema, type PathResult } from "@repo/validation"
import { useNavigation, useRouter } from "expo-router"
import { usePreventRemove } from "expo-router/react-navigation"
import { useEffect, useMemo, useRef, useState } from "react"
import { ActivityIndicator, Pressable, ScrollView, Text, TextInput, useWindowDimensions, View } from "react-native"
import Animated, { useAnimatedStyle, useReducedMotion, useSharedValue } from "react-native-reanimated"
import { useSafeAreaInsets } from "react-native-safe-area-context"
import { useTheme } from "@/hooks/useTheme"
import { RouteError, routeRequest, type SavedRoute } from "@/lib/routes"
import MapView, { routeBounds } from "../Map"
import { useRouteSession } from "../RouteSession"
import TileProviderPicker from "../TileProviderPicker"
import ActionModal from "@/components/ui/ActionModal"
import { formatDuration } from "../routeFormat"
import LegStrip from "./LegStrip"
import { Metric, Tool, useRouteUnits } from "./Controls"
import PointsSheet from "./PointsSheet"
import { pointLabel } from "./WaypointBadge"
import { useDraft } from "./useDraft"

type Panel = "activity" | "points" | "save" | "coordinates" | "clear" | "legs"
const SUMMARY_HEIGHT = 24 + 52 + 16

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
  const { height } = useWindowDimensions()
  const [expanded, setExpanded] = useState(height >= 540)
  const peek = SUMMARY_HEIGHT + insets.bottom
  const sheetTop = useSharedValue(height)
  const toolbar = useAnimatedStyle(() => ({
    transform: [{ translateY: sheetTop.value - 68 }],
  }))
  // Fit above the floating toolbar and summary. Limit the padding in landscape.
  const padding = {
    left: insets.left + 38, right: insets.right + 38, top: insets.top + 80,
    bottom: Math.max(36, Math.min(height - insets.top - 166, peek + (expanded ? 260 : 98))),
  }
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

  useEffect(() => {
    if (placing || message || error || suggestion || tileError) setExpanded(true)
  }, [placing, message, error, suggestion, tileError])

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
                                : "Tap a road to extend your route."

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

  const seconds = previous ? estimatedSeconds(activity, draft, previous) : 0
  return <View className="flex-1 bg-page">
    <MapView providerId={session.providerId} routes={routes} mapRef={state.map}
      isPicking={!editing && !tileError} onPickLocation={state.pick}
      editor={{
        camera, initialView, points: pins, closed, pending, reset: state.reset,
        onSelect: mode === "add" ? undefined : mode === "move" ? i => state.pick(pins[i]) : showPoints,
        onMove: editing ? state.move : undefined,
        onMapError: setTileError,
        onLegs: result && editing ? selectLegs : undefined,
      }} />

    <View pointerEvents="box-none" className="absolute flex-row items-center gap-2"
      style={{ top: insets.top + 10, left: insets.left + 14, right: insets.right + 14 }}>
      <Tool floating icon="close" label="Close route editor"
        onPress={() => router.canGoBack() ? router.back() : router.replace("/routes")} />
      <View pointerEvents="box-none" className="flex-1">
        {saved && <Text numberOfLines={1} className="self-start rounded-full bg-surface px-3 py-2 font-semibold text-ink">
          {saved.name}
        </Text>}
      </View>
      <Tool floating icon="bookmarks-outline" label="My routes" onPress={() => router.dismissTo("/routes")} />
      <TileProviderPicker compact currentProviderId={session.providerId} onSelectProvider={session.selectProvider} />
      <Tool floating icon="expand-outline" label="Fit route" disabled={!points.length} onPress={fit} />
    </View>

    <Animated.View pointerEvents="box-none" style={[toolbar, {
      position: "absolute", top: 0, left: insets.left, right: insets.right,
      flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 9,
    }]}>
      <View className="flex-row items-center rounded-full bg-surface p-1 shadow-md">
        {(["add", "edit"] as const).map(tool => {
          const active = tool === mode
          const reopen = tool === "add" && closed
          return <Pressable key={tool} accessibilityRole="button"
            accessibilityState={{ selected: active, disabled: tool === "edit" && !points.length }}
            disabled={tool === "edit" && !points.length} onPress={() => {
              if (reopen) state.edit({ ...draft, closed: false })
              choose(tool)
            }}
            className={`h-11 flex-row items-center justify-center gap-1 rounded-full px-3 disabled:opacity-35 ${active ? "bg-accent-soft" : ""}`}>
            <Ionicons size={18} color={active ? colors.accentText : colors.ink}
              name={reopen ? "return-up-back-outline" : tool === "add" ? "add" : "create-outline"} />
            <Text maxFontSizeMultiplier={1.15} className={`text-sm font-bold ${active ? "text-accent-text" : "text-ink"}`}>
              {reopen ? "Reopen" : tool === "add" ? "Add" : "Edit"}
            </Text>
          </Pressable>
        })}
      </View>
      <Tool floating icon="arrow-undo-outline" label="Undo" disabled={!state.canUndo} onPress={() => state.history(false)} />
      <Tool floating icon="arrow-redo-outline" label="Redo" disabled={!state.canRedo} onPress={() => state.history(true)} />
    </Animated.View>

    <ActionModal visible presentation="docked" topInset={insets.top + 136}
      expanded={expanded} onExpandedChange={setExpanded} collapsedHeight={peek} animatedPosition={sheetTop}>
      <View className="h-[52px] flex-row items-center gap-3">
        <Pressable accessibilityRole="button" accessibilityLabel={`Activity, ${activity}`} onPress={() => open("activity")}
          className="h-11 flex-row items-center justify-center gap-1.5 rounded-full border border-line-strong px-3 active:bg-surface-muted">
          <Ionicons name={activity === "ride" ? "bicycle" : "footsteps-outline"} color={colors.ink} size={22} />
          <Ionicons name="chevron-down" color={colors.inkSecondary} size={14} />
        </Pressable>
        <Pressable accessibilityRole="button" accessibilityState={{ expanded }}
          accessibilityLabel={`${expanded ? "Collapse" : "Expand"} route details, ${distance(previous?.distance ?? 0)}, ${formatDuration(seconds)}`}
          onPress={() => setExpanded(!expanded)} className="h-full flex-1 flex-row items-center gap-2">
          <View style={{ flex: 1.2 }}>
            <Metric label={pending && previous ? "Previous" : "Distance"} value={distance(previous?.distance ?? 0)} />
          </View>
          <View className="flex-1">
            <Metric label="Est. time" value={formatDuration(seconds)} />
          </View>
        </Pressable>
        <Pressable accessibilityRole="button" accessibilityLabel={`Waypoints, ${points.length}`}
          className="min-h-11 justify-center" onPress={() => showPoints()}>
          <Text className="text-xs font-medium text-ink-secondary">Points</Text>
          <View className="flex-row items-center gap-1">
            <Text className="text-xl font-bold tabular-nums text-ink">{points.length}</Text>
            <Ionicons name="chevron-forward" color={colors.inkSecondary} size={14} />
          </View>
        </Pressable>
      </View>

      <View style={{ paddingBottom: insets.bottom + 16, paddingTop: expanded ? 12 : insets.bottom + 16 }}
        accessibilityElementsHidden={!expanded} importantForAccessibility={expanded ? "auto" : "no-hide-descendants"}>
        {previous && preview.resultDraft && (
          <View style={{ opacity: pending ? 0.4 : 1 }}>
            <LegStrip result={previous} draft={preview.resultDraft} onPress={() => showPoints()} />
          </View>
        )}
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
        <Pressable accessibilityRole="button" accessibilityState={{ disabled: !result || saving }}
          disabled={!result || saving} onPress={() => open("save")}
          style={{ opacity: !result || saving ? 0.45 : 1 }}
          className="mt-3 h-[52px] items-center justify-center rounded-full bg-accent active:opacity-80">
          <Text className="text-base font-bold text-on-accent">{copyId ? "Save copy" : "Save"}</Text>
        </Pressable>
      </View>
    </ActionModal>
    {dialog()}
  </View>
}
