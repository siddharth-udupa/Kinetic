import { Ionicons } from "@expo/vector-icons"
import type { RouteBatch } from "@repo/validation"
import { useIsFocused, useRouter } from "expo-router"
import { memo, useCallback, useEffect, useRef, useState } from "react"
import { ActivityIndicator, FlatList, Pressable, Text, View, type ViewToken } from "react-native"
import { SafeAreaView } from "react-native-safe-area-context"
import { RoutesSkeleton } from "@/components/ui/loading/MapSkeletons"
import ActionModal from "@/components/ui/ActionModal"
import MapView from "@/components/map/Map"
import { useRouteSession } from "@/components/map/RouteSession"
import { Tool, useDistance } from "@/components/map/editor/Controls"
import { useTheme } from "@/hooks/useTheme"
import { routeRequest } from "@/lib/routes"

type Summary = RouteBatch["routes"][number]
const visibility = { minimumViewTime: 200, itemVisiblePercentThreshold: 10 }

const RouteCard = memo(function RouteCard({ route, visible, remove }: {
  route: Summary, visible: boolean, remove: (route: Summary) => void
}) {
  const { colors } = useTheme()
  const { providerId } = useRouteSession()
  const distance = useDistance()
  const router = useRouter()
  return <View className="mb-4 overflow-hidden rounded-2xl border border-line bg-surface">
    <Pressable accessibilityRole="button" accessibilityLabel={`Edit ${route.name}, ${distance(route.distance)}`}
      onPress={() => router.push({ pathname: "/routes/[id]", params: { id: route.id } })}
      className="active:opacity-80">
      <View pointerEvents="none" className="h-52 items-center justify-center overflow-hidden bg-surface-muted">
        {visible && route.line ? <MapView isStatic providerId={providerId} encodedPolyline={route.line} />
          : <Ionicons name="map-outline" color={colors.inkDisabled} size={26} />}
      </View>
      <View className="py-3 pl-4 pr-14">
        <Text numberOfLines={1} className="text-lg font-bold text-ink">{route.name}</Text>
        <Text className="mt-1 text-sm tabular-nums text-ink-secondary">
          {distance(route.distance)}  ·  {Math.ceil(route.duration / 60)} min est.
        </Text>
      </View>
    </Pressable>
    <View className="absolute bottom-4 right-2">
      <Tool label={`Delete ${route.name}`} icon="trash-outline" onPress={() => remove(route)} />
    </View>
  </View>
})

export default function Routes() {
  const router = useRouter()
  const focused = useIsFocused()
  const { colors } = useTheme()
  const { libraryVersion } = useRouteSession()
  const loaded = useRef(-1)
  const request = useRef<AbortController | null>(null)
  const deleted = useRef(new Set<string>())
  const [routes, setRoutes] = useState<Summary[]>([])
  const [visible, setVisible] = useState(new Set<string>())
  const [next, setNext] = useState<RouteBatch["next"]>(null)
  const [loading, setLoading] = useState<"refresh" | "next" | null>("refresh")
  const [failure, setFailure] = useState<{ message: string, cursor: RouteBatch["next"] }>()
  const onVisible = useCallback(({ viewableItems }: { viewableItems: ViewToken[] }) => {
    setVisible(new Set(viewableItems.map(token => token.key)))
  }, [])

  const load = useCallback(async (cursor: RouteBatch["next"]) => {
    if (request.current) return
    const controller = new AbortController()
    request.current = controller
    const version = libraryVersion.current
    setLoading(cursor ? "next" : "refresh")
    setFailure(undefined)
    try {
      const query = cursor ? `?${new URLSearchParams(cursor)}` : ""
      const batch = await routeRequest<RouteBatch>(`/feed${query}`, { signal: controller.signal })
      if (controller.signal.aborted) return
      const incoming = batch.routes.filter(row => !deleted.current.has(row.id))
      setRoutes(old => {
        if (!cursor) return incoming
        const seen = new Set(old.map(row => row.id))
        return [...old, ...incoming.filter(row => !seen.has(row.id))]
      })
      loaded.current = version
      setNext(batch.next)
    } catch {
      if (!controller.signal.aborted) {
        setFailure({ message: "We couldn't load your routes. Check your connection and try again.", cursor })
      }
    } finally {
      if (request.current === controller) {
        request.current = null
        deleted.current.clear()
        setLoading(null)
      }
    }
  }, [libraryVersion])

  useEffect(() => {
    if (!focused) return
    if (loaded.current !== libraryVersion.current) load(null)
    return () => {
      request.current?.abort()
      request.current = null
      setLoading(null)
    }
  }, [focused, load, libraryVersion])

  const [target, remove] = useState<Summary>()
  const [deleting, setDeleting] = useState(false)
  const [deleteError, setDeleteError] = useState("")
  function closeDelete() {
    remove(undefined)
    setDeleteError("")
  }

  async function confirmDelete() {
    if (!target || deleting) return
    setDeleting(true)
    try {
      await routeRequest("", { method: "DELETE", body: { id: target.id, revision: target.revision } })
      libraryVersion.current++
      // A refresh may still be returning the snapshot from before deletion.
      if (request.current) deleted.current.add(target.id)
      setRoutes(rows => rows.filter(row => row.id !== target.id))
      closeDelete()
    } catch (error) {
      setDeleteError((error as Error).message)
    } finally {
      setDeleting(false)
    }
  }

  const refreshing = loading === "refresh" && routes.length > 0
  return <SafeAreaView style={{ flex: 1, backgroundColor: colors.page }}>
    <View className="flex-row items-center gap-2 px-2 py-2">
      <Tool icon="arrow-back" label="Go back" onPress={() => router.canGoBack() ? router.back() : router.replace("/dashboard")} />
      <Text className="flex-1 text-xl font-bold text-ink">My routes</Text>
      <Pressable accessibilityRole="button" onPress={() => router.push("/routes/new")}
        className="mr-2 min-h-11 flex-row items-center gap-1 rounded-full bg-accent px-4 active:opacity-80">
        <Ionicons name="add" color={colors.onAccent} size={18} />
        <Text className="font-bold text-on-accent">Create</Text>
      </Pressable>
    </View>
    <FlatList data={routes} keyExtractor={item => item.id} contentContainerStyle={{ padding: 16 }}
      renderItem={({ item }) => <RouteCard route={item} remove={remove} visible={focused && visible.has(item.id)} />}
      windowSize={5} initialNumToRender={4} onViewableItemsChanged={onVisible} viewabilityConfig={visibility}
      refreshing={refreshing} onRefresh={() => load(null)}
      onEndReachedThreshold={0.6} onEndReached={() => {
        if (next && focused && !failure && !loading) load(next)
      }}
      ListEmptyComponent={loading === "refresh" ? <RoutesSkeleton /> : !loading && !failure && !next ? <View className="mt-24 items-center gap-3">
        <Ionicons name="trail-sign-outline" size={42} color={colors.inkMuted} />
        <Text className="text-lg font-bold text-ink">Plan your first route</Text>
        <Text className="text-center text-ink-secondary">Tap Create, then choose a start and finish on the map.</Text>
      </View> : null}
      ListFooterComponent={loading === "refresh" ? null : loading === "next" ? <ActivityIndicator color={colors.accent} className="my-6" /> :
        failure || next ? <View className="items-center">
          {failure && <Text className="text-danger-text">{failure.message}</Text>}
          <Pressable accessibilityRole="button" className="p-4" onPress={() => load(failure ? failure.cursor : next)}>
            <Text className="font-semibold text-accent-text">{failure ? "Try again" : "Load more"}</Text>
          </Pressable>
        </View> : null}
    />
    <ActionModal visible={!!target} title={deleteError ? "Could not delete route" : "Delete route?"}
      description={deleteError || `“${target?.name}” will be permanently removed from your routes.`}
      icon="trash-outline" iconVariant="danger" onClose={deleting ? undefined : closeDelete}
      primaryButton={deleteError
        ? { label: "Close", onPress: closeDelete }
        : { label: "Delete", variant: "destructive", onPress: confirmDelete, isLoading: deleting }}
      secondaryButton={deleteError ? undefined : { label: "Cancel", variant: "outline", onPress: closeDelete, disabled: deleting }} />
  </SafeAreaView>
}
