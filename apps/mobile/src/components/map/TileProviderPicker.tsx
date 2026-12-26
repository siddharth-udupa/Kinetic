import ActionModal from "@/components/ui/ActionModal"
import { useState } from "react"
import { Text, TouchableOpacity, ScrollView, type StyleProp, type ViewStyle } from "react-native"
import { Ionicons } from "@expo/vector-icons"
import { tileProviders, DEFAULT_TILE_PROVIDER, type TileProviderId } from "@repo/maps"
import { useTheme } from "@/hooks/useTheme"
import MapStyleSchemeToggle from "./MapStyleSchemeToggle"

export type TileProviderPickerProps = {
  currentProviderId: TileProviderId
  onSelectProvider: (providerId: TileProviderId) => void
  compact?: boolean
  triggerStyle?: StyleProp<ViewStyle>
}

export default function TileProviderPicker({
  currentProviderId,
  onSelectProvider,
  compact,
  triggerStyle,
}: TileProviderPickerProps) {
  const [isPickerOpen, setIsPickerOpen] = useState(false)
  const { colors } = useTheme()
  const activeProvider = tileProviders[currentProviderId] || tileProviders[DEFAULT_TILE_PROVIDER]

  return (
    <>
      <TouchableOpacity
        onPress={() => setIsPickerOpen(true)}
        accessibilityRole="button"
        accessibilityLabel={`Map style, ${activeProvider.name}`}
        style={triggerStyle}
        className={compact ? "size-11 items-center justify-center rounded-full bg-surface shadow-md active:opacity-80"
          : "absolute top-3 right-3 z-10 bg-surface border border-line-strong px-3 py-1.5 rounded-full shadow-md flex-row items-center active:opacity-80"}
      >
        {compact ? <Ionicons name="layers-outline" size={22} color={colors.ink} /> : <>
          <Ionicons name="layers" size={16} color={colors.accent} />
          <Text className="text-ink text-xs font-semibold ml-1.5" numberOfLines={1}>
            {activeProvider.name.split(" ")[0]}
          </Text>
          <Ionicons name="chevron-down" size={12} color={colors.inkMuted} style={{ marginLeft: 4 }} />
        </>}
      </TouchableOpacity>

      <MapStyleModal visible={isPickerOpen} currentProviderId={currentProviderId}
        onSelectProvider={onSelectProvider} onClose={() => setIsPickerOpen(false)} />
    </>
  )
}

export function MapStyleModal({ visible, currentProviderId, onSelectProvider, onClose }:
  TileProviderPickerProps & { visible: boolean, onClose: () => void }) {
  const { colors } = useTheme()
  function select(id: TileProviderId) {
    onSelectProvider(id)
    onClose()
  }

  return (
    <ActionModal presentation="sheet" visible={visible} title="Map style" onClose={onClose}>
      <MapStyleSchemeToggle currentProviderId={currentProviderId} onSelectProvider={select} />
      <ScrollView>
        {(Object.keys(tileProviders) as TileProviderId[]).map(id => {
          const selected = currentProviderId === id
          return <TouchableOpacity key={id} onPress={() => select(id)}
            accessibilityRole="radio" accessibilityState={{ checked: selected }}
            className={`my-1 flex-row items-center gap-3 rounded-xl border p-4 ${selected
              ? "border-accent bg-accent-soft" : "border-line bg-surface-muted"}`}>
            <Text className="flex-1 font-semibold text-ink">{tileProviders[id].name}</Text>
            {selected && <Ionicons name="checkmark-circle" size={22} color={colors.accent} />}
          </TouchableOpacity>
        })}
      </ScrollView>
    </ActionModal>
  )
}
