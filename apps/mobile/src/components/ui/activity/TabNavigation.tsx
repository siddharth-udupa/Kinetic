import { Pressable, View, useWindowDimensions } from "react-native"
import Animated, { useReducedMotion } from "react-native-reanimated"
import { FeedText } from "@/components/FeedText"
import { usePressFeedback } from "@/components/ui/shell/Navigation"

const TABS = [
  { key: "overview", label: "Overview" },
  { key: "analysis", label: "Analysis" },
  { key: "segments", label: "Segments" },
  { key: "best_efforts", label: "Best efforts" },
] as const

export type TabType = typeof TABS[number]["key"]

export type ActivityTabNavigationProps = {
  activeTab: TabType
  onSelectTab: (tab: TabType) => void
}

export default function ActivityTabNavigation({ activeTab, onSelectTab }: ActivityTabNavigationProps) {
  const reduced = useReducedMotion()
  const { width, fontScale } = useWindowDimensions()
  const compact = width < 380 * fontScale
  const index = TABS.findIndex(tab => tab.key === activeTab)

  return (
    <View className="border-b border-activity-line px-2">
      <View className="flex-row" accessibilityRole="tablist">
        <Animated.View pointerEvents="none" style={{
          position: "absolute",
          left: 0,
          bottom: -1,
          width: `${100 / TABS.length}%`,
          transform: [{ translateX: `${index * 100}%` }],
          transitionProperty: "transform",
          transitionTimingFunction: "ease-out",
          transitionDuration: reduced ? 0 : 240,
        }}>
          <View className="mx-2 h-[3px] rounded-full bg-accent" />
        </Animated.View>
        {TABS.map(tab => (
          <TabButton key={tab.key} selected={activeTab === tab.key} label={tab.label}
            compact={compact} onPress={() => onSelectTab(tab.key)} />
        ))}
      </View>
    </View>
  )
}

function TabButton({ label, selected, compact, onPress }: {
  label: string
  selected: boolean
  compact: boolean
  onPress: () => void
}) {
  const press = usePressFeedback()
  return (
    <Pressable {...press.handlers} onPress={onPress} accessibilityRole="tab"
      accessibilityLabel={label} accessibilityState={{ selected }}
      className="min-h-12 flex-1 items-center justify-center px-0.5 py-2">
      <Animated.View style={[{ width: "100%" }, press.style]}>
        <FeedText weight="600" numberOfLines={1} adjustsFontSizeToFit
          style={{ fontSize: compact ? 12 : 13 }}
          className={selected ? "text-center text-accent-text" : "text-center text-activity-ink-secondary"}>
          {compact && label === "Best efforts" ? "Efforts" : label}
        </FeedText>
      </Animated.View>
    </Pressable>
  )
}
