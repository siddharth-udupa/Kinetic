import { View, Text, TouchableOpacity } from "react-native"

export type TabType = "overview" | "analysis" | "segments" | "best_efforts"

export type ActivityTabNavigationProps = {
  activeTab: TabType
  onSelectTab: (tab: TabType) => void
}

const TABS: { key: TabType; label: string }[] = [
  { key: "overview", label: "Overview" },
  { key: "analysis", label: "Analysis" },
  { key: "segments", label: "Segments" },
  { key: "best_efforts", label: "Best efforts" },
]

export default function ActivityTabNavigation({
  activeTab,
  onSelectTab,
}: ActivityTabNavigationProps) {
  return (
    <View className="mb-4 bg-activity-page px-3">
      <View className="flex-row">
        {TABS.map((tab) => {
          const isActive = activeTab === tab.key

          return (
            <TouchableOpacity
              key={tab.key}
              onPress={() => onSelectTab(tab.key)}
              className={`flex-1 items-center justify-center border-b-2 py-3 ${
                isActive ? "border-accent" : "border-activity-line"
              }`}
              activeOpacity={0.8}
              accessibilityRole="tab"
              accessibilityState={{ selected: isActive }}
            >
              <Text
                className={`text-xs font-bold text-center ${
                  isActive ? "text-accent-text" : "text-activity-ink-muted"
                }`}
              >
                {tab.label}
              </Text>
            </TouchableOpacity>
          )
        })}
      </View>
    </View>
  )
}
