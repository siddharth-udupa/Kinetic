import { Ionicons } from "@expo/vector-icons"
import { useState } from "react"
import { Pressable, StyleSheet, View } from "react-native"
import Animated, {
  type DerivedValue,
  interpolateColor,
  useAnimatedStyle,
  useReducedMotion,
} from "react-native-reanimated"
import { useSafeAreaInsets } from "react-native-safe-area-context"
import { FeedText } from "@/components/FeedText"
import ActionModal from "@/components/ui/ActionModal"
import { HeaderIconButton } from "@/components/ui/shell/Navigation"
import { useTheme } from "@/hooks/useTheme"

export const NAV_HEIGHT = 60

export type ActivityHeaderOverlayProps = {
  progress: DerivedValue<number>
  title: string
  onBack: () => void
  onDeleteActivity: () => void
  isDeleting: boolean
}

export default function ActivityHeaderOverlay({
  progress,
  title,
  onBack,
  onDeleteActivity,
  isDeleting,
}: ActivityHeaderOverlayProps) {
  const { colors } = useTheme()
  const insets = useSafeAreaInsets()
  const reduced = useReducedMotion()
  const [menuOpen, setMenuOpen] = useState(false)
  const bar = useAnimatedStyle(() => ({ opacity: progress.value }))
  const disc = useAnimatedStyle(() => ({
    backgroundColor: interpolateColor(progress.value, [0, 1], [colors.surface, colors.activityPanel]),
    shadowOpacity: 0.14 * (1 - progress.value),
    elevation: 4 * (1 - progress.value),
  }))
  const heading = useAnimatedStyle(() => ({
    opacity: progress.value * progress.value,
    transform: [{ translateY: reduced ? 0 : (1 - progress.value) * 8 }],
  }))

  return (
    <>
      {/* One pair of touch targets stays in place throughout the gesture. */}
      <View pointerEvents="box-none" className="absolute inset-x-0 top-0 z-20"
        style={{ paddingTop: insets.top, paddingLeft: insets.left + 12, paddingRight: insets.right + 12 }}>
        <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, {
          backgroundColor: colors.activityPanel,
          borderBottomColor: colors.activityLine,
          borderBottomWidth: StyleSheet.hairlineWidth,
        }, bar]} />
        <View pointerEvents="box-none" className="flex-row items-center" style={{ height: NAV_HEIGHT }}>
          <Animated.View style={[styles.disc, disc]}>
            <HeaderIconButton icon="arrow-back" label="Go back" onPress={onBack} />
          </Animated.View>
          <Animated.View pointerEvents="none" aria-hidden style={[{ flex: 1, paddingHorizontal: 12 }, heading]}>
            <FeedText weight="700" numberOfLines={1} className="text-center text-base text-activity-ink">
              {title}
            </FeedText>
          </Animated.View>
          <Animated.View style={[styles.disc, disc]}>
            <HeaderIconButton icon="ellipsis-horizontal" label="Activity options" onPress={() => setMenuOpen(true)} />
          </Animated.View>
        </View>
      </View>

      <ActionModal presentation="sheet" visible={menuOpen} title="Activity options" onClose={() => setMenuOpen(false)}>
        <Pressable
          accessibilityRole="button"
          disabled={isDeleting}
          onPress={() => {
            setMenuOpen(false)
            onDeleteActivity()
          }}
          className="min-h-14 flex-row items-center gap-3 rounded-2xl bg-danger-soft px-4 active:opacity-70"
        >
          <Ionicons name="trash-outline" size={21} color={colors.dangerText} />
          <FeedText weight="600" className="flex-1 text-base text-danger-text">Delete activity</FeedText>
        </Pressable>
      </ActionModal>
    </>
  )
}

const styles = StyleSheet.create({
  disc: {
    borderRadius: 22,
    shadowRadius: 6,
    shadowOffset: { width: 0, height: 2 },
  },
})
