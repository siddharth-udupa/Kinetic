import { SlideShell } from "./primitives"

export default function WelcomeSlide({ name, onNext }: { name: string; onNext: () => void }) {
  return (
    <SlideShell nextLabel="Get started" onNext={onNext}>
      <div className="text-center">
        <svg
          aria-hidden
          viewBox="0 0 184 84"
          className="mx-auto mb-6 w-44 text-accent"
          fill="none"
          stroke="currentColor"
          strokeWidth="4"
        >
          <path
            d="M14 65h19c17 0 18-40 36-40 15 0 9 30 24 30s17-36 37-36h39"
            strokeWidth="16"
            className="text-accent-soft"
          />
          <path d="M14 65h19c17 0 18-40 36-40 15 0 9 30 24 30s17-36 37-36h39" />
          <circle cx="14" cy="65" r="7" className="fill-page" />
          <circle cx="169" cy="19" r="12" stroke="none" className="fill-accent-soft" />
          <circle cx="169" cy="19" r="6" className="fill-accent" />
        </svg>
        <h1 className="text-3xl font-bold tracking-tight text-balance wrap-anywhere text-ink sm:text-4xl">
          Welcome{name ? `, ${name}` : ""}
        </h1>
        <p className="mt-3 text-base text-ink-secondary">Let’s set up your profile.</p>
      </div>
    </SlideShell>
  )
}
