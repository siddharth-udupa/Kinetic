import { useLocalSearchParams, useRouter } from "expo-router"
import { useEffect, useState } from "react"
import { ActivityIndicator, Pressable, Text } from "react-native"
import { SafeAreaView } from "react-native-safe-area-context"
import Editor from "@/components/map/editor/Editor"
import { useTheme } from "@/hooks/useTheme"
import { routeRequest, type SavedRoute } from "@/lib/routes"

export default function RouteScreen() {
  const { id } = useLocalSearchParams<{ id: string }>()
  const [attempt, retry] = useState(0)
  return id === "new" ? <Editor /> : <LoadRoute key={`${id}-${attempt}`} id={id} retry={() => retry(attempt + 1)} />
}

function LoadRoute({ id, retry }: { id: string, retry: () => void }) {
  const { colors } = useTheme()
  const router = useRouter()
  const [saved, setSaved] = useState<SavedRoute>()
  const [error, setError] = useState("")
  useEffect(() => {
    const controller = new AbortController()
    routeRequest<SavedRoute>(`?id=${encodeURIComponent(id)}`, { signal: controller.signal })
      .then(route => { if (!controller.signal.aborted) setSaved(route) })
      .catch(error => { if (!controller.signal.aborted) setError(error.message) })
    return () => controller.abort()
  }, [id])
  if (saved) return <Editor saved={saved} />
  return <SafeAreaView style={{ flex: 1, alignItems: "center", justifyContent: "center", gap: 12, backgroundColor: colors.page, padding: 24 }}>
    {error ? <>
      <Text className="text-center text-ink">{error}</Text>
      <Pressable onPress={retry} className="p-3">
        <Text className="font-bold text-accent-text">Try again</Text>
      </Pressable>
    </> : <ActivityIndicator color={colors.accent} />}
    <Pressable onPress={() => router.canGoBack() ? router.back() : router.replace("/routes")} className="p-3">
      <Text className="text-ink">Go back</Text>
    </Pressable>
  </SafeAreaView>
}
