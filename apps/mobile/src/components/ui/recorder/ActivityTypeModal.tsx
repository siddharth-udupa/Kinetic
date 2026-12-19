import ActionModal from "@/components/ui/ActionModal"
import { Text, TouchableOpacity } from "react-native"
import { Ionicons } from "@expo/vector-icons"
import type { ActivityTypes } from "@repo/types"
import { useTheme } from "@/hooks/useTheme"

export type ActivityTypeModalProps = {
  visible: boolean
  activityType: ActivityTypes
  onSelectActivity: (type: ActivityTypes) => void
  onClose: () => void
}

export default function ActivityTypeModal({
  visible,
  activityType,
  onSelectActivity,
  onClose,
}: ActivityTypeModalProps) {
  const { colors } = useTheme()

  const options: Array<{ type: ActivityTypes; label: string; icon: keyof typeof Ionicons.glyphMap }> = [
    { type: "run", label: "Run", icon: "footsteps" },
    { type: "ride", label: "Ride", icon: "bicycle" },
    { type: "walk", label: "Walk", icon: "walk" },
  ]

  return (
    <ActionModal presentation="sheet" visible={visible} title="Activity type" onClose={onClose}>
      {options.map((opt) => {
        const isSelected = activityType === opt.type
        return (
          <TouchableOpacity
            key={opt.type}
            onPress={() => {
              onSelectActivity(opt.type)
              onClose()
            }}
            className={`flex-row items-center p-3.5 rounded-xl mb-2.5 border ${
              isSelected
                ? "bg-accent-soft border-accent"
                : "bg-surface-muted-hover border-line"
            }`}
          >
            <Ionicons name={opt.icon} size={24} color={colors.accent} />
            <Text className="font-bold text-ink text-base ml-3 flex-1">
              {opt.label}
            </Text>
            {isSelected && (
              <Ionicons name="checkmark-circle" size={22} color={colors.accent} />
            )}
          </TouchableOpacity>
        )
      })}
    </ActionModal>
  )
}
