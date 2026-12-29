import { MaterialCommunityIcons, Ionicons } from "@expo/vector-icons"
import type { ActivityTypes } from "@repo/types"
import { ScrollView, TouchableOpacity, View } from "react-native"
import { FeedText } from "@/components/FeedText"
import { feedSport, RECORDING_SPORTS } from "@/components/feedSport"
import ActionModal from "@/components/ui/ActionModal"
import { useTheme } from "@/hooks/useTheme"

export default function ActivityTypeModal({ visible, activityType, onSelectActivity, onClose }: {
  visible: boolean
  activityType: ActivityTypes
  onSelectActivity: (type: ActivityTypes) => void
  onClose: () => void
}) {
  const { colors } = useTheme()

  return (
    <ActionModal presentation="sheet" visible={visible} title="Choose a sport" onClose={onClose}>
      <ScrollView bounces={false}>
        {RECORDING_SPORTS.map(type => {
          const selected = type === activityType
          const sport = feedSport(type)
          return (
            <TouchableOpacity key={type} accessibilityRole="radio" accessibilityState={{ checked: selected }}
              onPress={() => {
                onSelectActivity(type)
                onClose()
              }}
              className="min-h-16 flex-row items-center gap-4 py-2 pr-2">
              <View className={`size-11 items-center justify-center rounded-full ${selected ? "bg-accent-soft" : "bg-surface-muted"}`}>
                <MaterialCommunityIcons name={sport.icon} size={25} color={selected ? colors.accent : colors.ink} />
              </View>
              <FeedText weight="600" className="flex-1 text-base text-ink">{sport.label}</FeedText>
              {selected && <Ionicons name="checkmark-circle" size={24} color={colors.accent} />}
            </TouchableOpacity>
          )
        })}
      </ScrollView>
    </ActionModal>
  )
}
