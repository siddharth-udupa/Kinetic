import { AppearanceFields, type AppearanceProps } from "@/components/PreferenceFields"
import { SlideHeading, SlideShell } from "./primitives"

type Props = AppearanceProps & {
  onBack: () => void
  onNext: () => void
}

export default function AppearanceSlide({ onBack, onNext, ...fields }: Props) {
  return (
    <SlideShell onBack={onBack} onNext={onNext}>
      <SlideHeading title="Appearance" />
      <AppearanceFields {...fields} />
    </SlideShell>
  )
}
