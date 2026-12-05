"use client"

import { useCallback, useState } from "react"
import {
  DEFAULT_TILE_PROVIDER,
  getTileProviderForScheme,
  type TileProviderId,
  type TileStyleScheme,
} from "@repo/maps"
import { useTheme } from "@/hooks/useTheme"

type Choice = { forScheme: TileStyleScheme; providerId: TileProviderId }

/**
 * The theme picks the basemap palette on load and whenever it changes. A
 * manual Light/Dark choice overrides it until the theme changes again; picking
 * a raster style keeps that provider across theme changes.
 */
export function useMapProvider() {
  const { isDark } = useTheme()
  const scheme: TileStyleScheme = isDark ? "dark" : "light"
  const [familyId, setFamilyId] = useState<TileProviderId>(DEFAULT_TILE_PROVIDER)
  const [choice, setChoice] = useState<Choice | null>(null)

  const isManual = choice?.forScheme === scheme
  const providerId = isManual
    ? (choice as Choice).providerId
    : getTileProviderForScheme(familyId, scheme)

  const selectProvider = useCallback(
    (id: TileProviderId) => {
      setFamilyId(getTileProviderForScheme(id, "light"))
      setChoice({ forScheme: scheme, providerId: id })
    },
    [scheme]
  )

  return { providerId, scheme, selectProvider }
}
