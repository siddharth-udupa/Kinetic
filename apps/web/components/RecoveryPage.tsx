type RecoveryPageProps = {
  title: string
  description: string
  href?: string
  linkLabel?: string
  retry?: () => void
  retryLabel?: string
  pending?: boolean
  digest?: string
}

const primary = "inline-flex min-h-12 items-center justify-center rounded-full bg-ink px-6 font-semibold text-surface hover:bg-ink-secondary focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-accent disabled:opacity-60"
const secondary = "inline-flex min-h-12 items-center px-2 font-semibold text-accent-text hover:underline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-accent"

// Keep this usable without the router, theme provider or even the root layout.
export default function RecoveryPage({
  title, description, href = "/", linkLabel = "Go home", retry, retryLabel = "Try again", pending, digest,
}: RecoveryPageProps) {
  return (
    <main className="flex flex-1 flex-col items-center justify-center bg-page px-5 py-12 text-center font-(family-name:--font-geist-sans) text-ink">
      <svg aria-hidden="true" viewBox="0 0 180 72" fill="none" strokeWidth="5" strokeLinecap="round" className="mb-7 w-40 sm:w-48">
        <path className="stroke-accent" d="M14 56h34a12 12 0 0 0 0-24H36a12 12 0 0 1 0-24h43a12 12 0 0 1 12 12v8" />
        <path className="stroke-ink-muted" strokeDasharray="2 10" d="M91 40v2a14 14 0 0 0 14 14h8" />
        <path className="stroke-accent" d="M128 56h6a14 14 0 0 0 14-14v-8a14 14 0 0 1 14-14h4" />
        <circle className="fill-page stroke-accent" cx="14" cy="56" r="7" />
        <circle className="fill-ink stroke-page" cx="166" cy="20" r="10" />
      </svg>
      <div role={retry ? "alert" : undefined}>
        <h1 className="mx-auto max-w-xl text-balance text-3xl font-bold tracking-tighter sm:text-5xl">{title}</h1>
        <p className="mx-auto mt-4 max-w-md text-pretty leading-7 text-ink-secondary sm:text-lg">{description}</p>
      </div>
      <div className="mt-7 flex flex-wrap items-center justify-center gap-x-5 gap-y-2">
        {retry && (
          <button type="button" onClick={retry} disabled={pending} className={primary}>
            {pending ? "Trying again…" : retryLabel}
          </button>
        )}
        <a href={href} className={retry ? secondary : primary}>{linkLabel}</a>
      </div>
      {digest && /^\d+$/.test(digest) && (
        <p className="mt-6 text-sm text-ink-muted">Error reference {digest}</p>
      )}
    </main>
  )
}
