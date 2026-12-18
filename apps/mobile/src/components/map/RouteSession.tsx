import type { ViewState } from "@maplibre/maplibre-react-native"
import { createContext, useContext, useRef, type ReactNode } from "react"
import { useMapProvider } from "@/hooks/useMapProvider"

type CameraView = Pick<ViewState, "center" | "zoom">
type Session = ReturnType<typeof useMapProvider> & {
  camera: React.RefObject<CameraView | null>
  libraryVersion: React.RefObject<number>
}

const RouteContext = createContext<Session | null>(null)

// Keep the camera out of URLs and storage. The authenticated stack resets
// this context when accounts change.
export function RouteSession({ children }: { children: ReactNode }) {
  const provider = useMapProvider()
  const camera = useRef<CameraView | null>(null)
  const libraryVersion = useRef(0)
  return <RouteContext.Provider value={{ ...provider, camera, libraryVersion }}>
    {children}
  </RouteContext.Provider>
}

export function useRouteSession() {
  const session = useContext(RouteContext)
  if (!session) throw new Error("Routes require the authenticated stack.")
  return session
}
