export default function ProgressHeader({ step, total }: { step: number; total: number }) {
  return (
    <div className="flex shrink-0 items-center gap-4 py-4 sm:py-6">
      <span className="text-sm font-medium text-ink-secondary tabular-nums" aria-live="polite">
        Step {step} of {total}
      </span>
      <div
        className="h-1.5 flex-1 overflow-hidden rounded-full bg-line"
        role="progressbar"
        aria-label="Setup progress"
        aria-valuemin={0}
        aria-valuemax={total}
        aria-valuenow={step}
        aria-valuetext={`Step ${step} of ${total}`}
      >
        <div
          className="h-full origin-left rounded-full bg-accent motion-safe:transition-transform motion-safe:duration-300 motion-safe:ease-out"
          style={{ transform: `scaleX(${step / total})` }}
        />
      </div>
    </div>
  )
}
