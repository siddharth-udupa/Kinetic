import { useLocalSearchParams } from "expo-router"
import Editor from "@/components/map/editor/Editor"
import DetailLoader from "@/components/ui/DetailLoader"
import { routeRequest, type SavedRoute } from "@/lib/routes"

function loadRoute(id: string, signal: AbortSignal) {
  return routeRequest<SavedRoute>(`?id=${encodeURIComponent(id)}`, { signal })
}

export default function RouteScreen() {
  const { id } = useLocalSearchParams<{ id: string }>()
  if (id === "new") return <Editor />
  return (
    <DetailLoader key={id} kind="route" id={id} load={loadRoute}>
      {saved => <Editor saved={saved} />}
    </DetailLoader>
  )
}
