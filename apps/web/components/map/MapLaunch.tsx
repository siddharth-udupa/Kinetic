"use client"

import type { TileProviderId } from "@repo/maps"
import { createContext, useContext, useEffect, useState, type ReactNode } from "react"
import { usePathname } from "next/navigation"

export type MapViewState = { center: [number, number], zoom: number, providerId: TileProviderId }
type Launch = { accountId: string, view: MapViewState }
const LaunchContext = createContext<{
  launch?: Launch
  setLaunch: (launch?: Launch) => void
} | null>(null)

// Only an in-tab trip from Maps to a new draft carries a camera. Keep precise
// coordinates out of browser storage, history entries and URLs.
export default function MapLaunch({ children }: { children: ReactNode }) {
  const [launch, setLaunch] = useState<Launch>()
  const path = usePathname()
  useEffect(() => {
    if (path !== "/maps" && path !== "/maps/routes/new") setLaunch(undefined)
  }, [path])
  return <LaunchContext.Provider value={{ launch, setLaunch }}>{children}</LaunchContext.Provider>
}

export function useMapLaunch() {
  const context = useContext(LaunchContext)
  if (!context) throw new Error("Missing Maps layout")
  return context
}
