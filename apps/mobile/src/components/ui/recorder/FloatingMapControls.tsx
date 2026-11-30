import { View, TouchableOpacity } from "react-native"
import { Ionicons } from "@expo/vector-icons"
import { useTheme } from "@/hooks/useTheme"

export type FloatingMapControlsProps = {
  onOpenLayerPicker: () => void
  onRecenterLocation: () => void
  onOpenInfo: () => void
}

export default function FloatingMapControls({
  onOpenLayerPicker,
  onRecenterLocation,
  onOpenInfo,
}: FloatingMapControlsProps) {
  const { colors } = useTheme()

  return (
    // `box-none` keeps the full-width row from swallowing map gestures: only the
    // buttons themselves are touch targets, and the empty space around them lets
    // the map underneath pan and zoom.
    <View
      pointerEvents="box-none"
      className="px-4 mb-3 flex-row justify-between items-end"
    >
      <TouchableOpacity
        onPress={onOpenInfo}
        accessibilityRole="button"
        accessibilityLabel="Map info"
        className="w-10 h-10 rounded-full bg-surface border border-line justify-center items-center shadow-md active:scale-95"
      >
        <Ionicons name="information-outline" size={20} color={colors.inkSecondary} />
      </TouchableOpacity>

      <View pointerEvents="box-none" className="flex-col items-center gap-3">
        <TouchableOpacity
          onPress={onOpenLayerPicker}
          accessibilityRole="button"
          accessibilityLabel="Choose map style"
          className="w-11 h-11 rounded-full bg-surface border border-line justify-center items-center shadow-lg active:scale-95"
        >
          <Ionicons name="layers-outline" size={20} color={colors.ink} />
        </TouchableOpacity>

        <TouchableOpacity
          onPress={onRecenterLocation}
          accessibilityRole="button"
          accessibilityLabel="Recenter location"
          className="w-11 h-11 rounded-full bg-surface border border-line justify-center items-center shadow-lg active:scale-95"
        >
          <Ionicons name="locate-outline" size={20} color={colors.ink} />
        </TouchableOpacity>
      </View>
    </View>
  )
}
