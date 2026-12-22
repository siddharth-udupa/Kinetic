import { SYSTEMS } from "@repo/units"
import { useId } from "react"
import { ChoiceCard, SlideHeading, SlideShell } from "./primitives"
import type { UnitChoice } from "./steps"

type Props = {
  choice: UnitChoice
  onChange: (value: UnitChoice) => void
  onBack: () => void
  onNext: () => void
}

const choices = [
  ...SYSTEMS,
  {
    value: "custom",
    label: "Custom",
    icon: "options-outline",
    summary: "Choose each unit separately",
  },
] as const

export default function UnitsSystemSlide({ choice, onChange, onBack, onNext }: Props) {
  const groupName = useId()

  return (
    <SlideShell onBack={onBack} onNext={onNext}>
      <SlideHeading title="Choose your units" />
      <div role="radiogroup" aria-label="Measurement system" className="grid gap-3">
        {choices.map((option) => (
          <ChoiceCard
            key={option.value}
            name={groupName}
            icon={option.icon}
            title={option.label}
            subtitle={option.summary}
            selected={choice === option.value}
            onPress={() => onChange(option.value)}
          />
        ))}
      </div>
    </SlideShell>
  )
}
