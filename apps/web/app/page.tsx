import Link from "next/link"
import { APP_NAME } from "@repo/shared"
import TrackBend from "@/components/TrackBend"

export default function Home() {
  return (
    <main className="mx-auto grid w-full max-w-7xl flex-1 items-center gap-8 px-5 py-8 font-(family-name:--font-geist-sans) text-ink sm:px-10 lg:grid-cols-2 lg:py-12">
      <div>
        <h1 className="text-[clamp(3.5rem,7.5vw,7rem)] leading-[0.95] font-extrabold tracking-[-0.075em]">
          Every lap.<br />Every mile.
        </h1>
        <p className="mt-6 max-w-sm text-lg leading-7 text-ink-secondary">
          Plan a loop, log a workout and look back at your runs, rides and swims with {APP_NAME}.
        </p>
        <div className="mt-8 flex flex-wrap items-center gap-5">
          <Link href="/dashboard" className="rounded-full bg-ink px-6 py-3 font-semibold text-surface hover:bg-ink-secondary focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-accent">Open my feed</Link>
          <Link href="/maps?planner=1" className="py-3 font-semibold text-accent-text hover:underline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-accent">Plan a loop</Link>
        </div>
      </div>
      <div className="relative min-h-60 self-stretch overflow-hidden rounded-3xl lg:min-h-[32rem]">
        <TrackBend />
      </div>
    </main>
  )
}
