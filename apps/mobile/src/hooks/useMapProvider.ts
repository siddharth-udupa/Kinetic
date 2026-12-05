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
 * Same rule as web: follow the app theme by default, keep an explicit map
 * Light/Dark choice until the theme changes, and keep raster choices intact.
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
