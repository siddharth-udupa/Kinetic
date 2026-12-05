import { View, Text, TouchableOpacity } from "react-native"
import {
  getTileProviderForScheme,
  getTileProviderScheme,
  TILE_STYLE_SCHEMES,
  type TileProviderId,
} from "@repo/maps"

type MapStyleSchemeToggleProps = {
  currentProviderId: TileProviderId
  onSelectProvider: (id: TileProviderId) => void
}

/** Light/dark choice for the self-hosted basemap. Raster styles have no
 *  palette variant, so the control disappears for them. */
export default function MapStyleSchemeToggle({
  currentProviderId,
  onSelectProvider,
}: MapStyleSchemeToggleProps) {
  const currentScheme = getTileProviderScheme(currentProviderId)
  if (!currentScheme) return null

  return (
    <View className="flex-row gap-2 mb-3">
      {TILE_STYLE_SCHEMES.map((scheme) => {
        const isSelected = scheme === currentScheme
        return (
          <TouchableOpacity
            key={scheme}
            onPress={() =>
              onSelectProvider(
                getTileProviderForScheme(currentProviderId, scheme)
              )
            }
            className={`flex-1 py-2 rounded-lg border items-center ${
              isSelected
                ? "bg-accent-soft border-accent"
                : "bg-surface-muted border-line"
            }`}
          >
            <Text
              className={`text-xs font-semibold ${
                isSelected ? "text-accent" : "text-ink-secondary"
              }`}
            >
              {scheme === "dark" ? "Dark map" : "Light map"}
            </Text>
          </TouchableOpacity>
        )
      })}
    </View>
  )
}
