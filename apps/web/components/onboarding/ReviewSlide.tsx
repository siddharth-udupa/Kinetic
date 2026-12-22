import {
  ELEVATION_LABELS,
  PACE_LABELS,
  SPEED_LABELS,
  SYSTEM_LABELS,
  TIME_LABELS,
  WEIGHT_LABELS,
  type OnboardingPrefs,
} from "@repo/units"
import { ChevronRight } from "lucide-react"
import { distanceLabels, themeLabels } from "@/components/PreferenceFields"
import { Banner, SlideHeading, SlideShell } from "./primitives"
import type { Step, UnitChoice } from "./steps"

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
  return (
    <button
      type="button"
      onClick={onEdit}
      aria-label={`Change ${label}, ${value}`}
      className="flex min-w-0 cursor-pointer items-center gap-1 rounded-lg px-2 py-1.5 text-start hover:bg-surface-muted focus-visible:outline-2 focus-visible:outline-accent motion-safe:transition-colors sm:px-3 sm:py-2.5"
    >
      <span className="min-w-0 flex-1">
        <span className="block text-[13px] text-ink-secondary">{label}</span>
        <span className="block text-sm font-semibold wrap-anywhere text-ink sm:text-base">{value}</span>
      </span>
      <ChevronRight className="shrink-0 text-ink-muted" size={15} aria-hidden />
    </button>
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
      {error && <div role="alert"><Banner tone="danger" icon="alert-circle-outline">{error}</Banner></div>}

      <div className="divide-y divide-line rounded-2xl border border-line bg-surface px-2 sm:px-3">
        <div className="grid py-1 sm:py-1.5">
          <ReviewItem label="Username" value={`@${username}`} onEdit={() => onEdit("username")} />
        </div>
        <div className="grid grid-cols-2 gap-x-2 py-1 sm:gap-x-6 sm:py-1.5">
          <ReviewItem
            label="Unit system"
            value={units === "custom" ? "Custom" : SYSTEM_LABELS[units]}
            onEdit={() => onEdit("units")}
          />
          <ReviewItem label="Distance" value={distanceLabels[prefs.distanceUnit]} onEdit={editUnits} />
          <ReviewItem label="Elevation" value={ELEVATION_LABELS[prefs.elevationUnit]} onEdit={editUnits} />
          <ReviewItem label="Pace" value={PACE_LABELS[prefs.paceUnit]} onEdit={editUnits} />
          <ReviewItem label="Speed" value={SPEED_LABELS[prefs.speedUnit]} onEdit={editUnits} />
          <ReviewItem label="Weight" value={WEIGHT_LABELS[prefs.weightUnit]} onEdit={editUnits} />
        </div>
        <div className="grid grid-cols-2 gap-x-2 py-1 sm:gap-x-6 sm:py-1.5">
          <ReviewItem label="Theme" value={themeLabels[prefs.theme]} onEdit={editAppearance} />
          <ReviewItem label="Time format" value={TIME_LABELS[prefs.timeFormat]} onEdit={editAppearance} />
        </div>
      </div>
    </SlideShell>
  )
}
