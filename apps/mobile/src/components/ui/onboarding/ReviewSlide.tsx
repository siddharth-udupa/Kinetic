import {
  ELEVATION_LABELS,
  PACE_LABELS,
  SPEED_LABELS,
  SYSTEM_LABELS,
  TIME_LABELS,
  WEIGHT_LABELS,
  type OnboardingPrefs,
  type Step,
  type UnitChoice,
} from "@repo/units"
import { ChevronRight } from "lucide-react-native"
import { Pressable, View } from "react-native"
import { useTheme } from "@/hooks/useTheme"
import { distanceLabels } from "./UnitsDetailSlide"
import { themeLabels } from "./AppearanceSlide"
import { Banner } from "./primitives"
import { Label, SlideHeading, SlideShell } from "./Slide"

type Props = {
  prefs: OnboardingPrefs
  username: string
  units: UnitChoice
  onBack: () => void
  onEdit: (slide: Step) => void
  onFinish: () => void
  isSaving: boolean
  error: string | null
}

function ReviewItem({ label, value, onEdit }: { label: string; value: string; onEdit: () => void }) {
  const { colors } = useTheme()
  return (
    <Pressable accessibilityRole="button" onPress={onEdit} accessibilityLabel={`Change ${label}, ${value}`}
      className="flex-1 flex-row items-center gap-1 rounded-lg px-2 py-1.5 active:bg-surface-muted">
      <View className="flex-1">
        <Label className="text-[13px] leading-[19px] text-ink-secondary">{label}</Label>
        <Label weight="semibold" className="text-[14px] leading-[20px] text-ink">{value}</Label>
      </View>
      <ChevronRight size={15} color={colors.inkMuted} />
    </Pressable>
  )
}

export default function ReviewSlide({
  prefs, username, units, onBack, onEdit, onFinish, isSaving, error,
}: Props) {
  const editUnits = () => onEdit(units === "custom" ? "details" : "units")
  const editAppearance = () => onEdit("appearance")

  return (
    <SlideShell onBack={onBack} onNext={onFinish} nextLabel="Finish" loading={isSaving}>
      <SlideHeading title="Review your setup" />
      {error && <View accessibilityRole="alert"><Banner tone="danger" icon="alert-circle-outline">{error}</Banner></View>}

      <View className="rounded-2xl border border-line bg-surface px-2">
        <View className="flex-row py-1">
          <ReviewItem label="Username" value={`@${username}`} onEdit={() => onEdit("username")} />
        </View>
        <View className="flex-row gap-2 border-t border-line py-1">
          <ReviewItem
            label="Unit system"
            value={units === "custom" ? "Custom" : SYSTEM_LABELS[units]}
            onEdit={() => onEdit("units")}
          />
          <ReviewItem label="Distance" value={distanceLabels[prefs.distanceUnit]} onEdit={editUnits} />
        </View>
        <View className="flex-row gap-2 py-1">
          <ReviewItem label="Elevation" value={ELEVATION_LABELS[prefs.elevationUnit]} onEdit={editUnits} />
          <ReviewItem label="Pace" value={PACE_LABELS[prefs.paceUnit]} onEdit={editUnits} />
        </View>
        <View className="flex-row gap-2 py-1">
          <ReviewItem label="Speed" value={SPEED_LABELS[prefs.speedUnit]} onEdit={editUnits} />
          <ReviewItem label="Weight" value={WEIGHT_LABELS[prefs.weightUnit]} onEdit={editUnits} />
        </View>
        <View className="flex-row gap-2 border-t border-line py-1">
          <ReviewItem label="Theme" value={themeLabels[prefs.theme]} onEdit={editAppearance} />
          <ReviewItem label="Time format" value={TIME_LABELS[prefs.timeFormat]} onEdit={editAppearance} />
        </View>
      </View>
    </SlideShell>
  )
}
