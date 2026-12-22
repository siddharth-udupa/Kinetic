import { SYSTEM_DEFAULTS, type OnboardingPrefs } from "@repo/units"
import { RotateCcw } from "lucide-react"
import { UnitFields } from "@/components/PreferenceFields"
import { SlideHeading, SlideShell } from "./primitives"

type Props = {
  prefs: OnboardingPrefs
  onChange: <K extends keyof OnboardingPrefs>(key: K, value: OnboardingPrefs[K]) => void
  onBack: () => void
  onNext: () => void
}

export default function UnitsDetailSlide({ prefs, onChange, onBack, onNext }: Props) {
  const defaults = SYSTEM_DEFAULTS[prefs.distanceUnit]
  const isDefault =
    prefs.elevationUnit === defaults.elevationUnit &&
    prefs.paceUnit === defaults.paceUnit &&
    prefs.speedUnit === defaults.speedUnit &&
    prefs.weightUnit === defaults.weightUnit

  function resetToSystem() {
    onChange("elevationUnit", defaults.elevationUnit)
    onChange("paceUnit", defaults.paceUnit)
    onChange("speedUnit", defaults.speedUnit)
    onChange("weightUnit", defaults.weightUnit)
  }

  return (
    <SlideShell onBack={onBack} onNext={onNext}>
      <SlideHeading title="Custom units">
        <button
          type="button"
          className="flex min-h-10 cursor-pointer items-center gap-1.5 rounded-lg px-1 text-sm font-semibold text-accent-text disabled:cursor-default disabled:text-ink-muted focus-visible:outline-2 focus-visible:outline-accent"
          onClick={resetToSystem}
          disabled={isDefault}
          aria-label={`Reset to ${prefs.distanceUnit} units`}
        >
          <RotateCcw size={15} aria-hidden />
          Reset
        </button>
      </SlideHeading>
      <UnitFields prefs={prefs} onChange={onChange} />
    </SlideShell>
  )
}
