"use client"

import { Check, Flame } from "lucide-react"
import Link from "next/link"
import { useEffect, useState } from "react"
import { loadWeeklyStreak } from "./streak"
import StreakSkeleton from "./StreakSkeleton"

const weekdays = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"]
type Streak = Awaited<ReturnType<typeof loadWeeklyStreak>>

export default function WeeklyStreak() {
  const [visible, setVisible] = useState(false)
  useEffect(() => {
    // The dashboard hides the entire sidebar card below Tailwind's lg breakpoint.
    const desktop = window.matchMedia("(min-width: 64rem)")
    const sync = () => setVisible(desktop.matches)
    sync()
    desktop.addEventListener("change", sync)
    return () => desktop.removeEventListener("change", sync)
  }, [])

  return visible ? <StreakContent /> : <StreakSkeleton />
}

function StreakContent() {
  const [streak, setStreak] = useState<Streak | null>()
  useEffect(() => {
    let active = true
    async function refresh() {
      try {
        const result = await loadWeeklyStreak(Intl.DateTimeFormat().resolvedOptions().timeZone)
        if (!active) return
        setStreak(result)
        const midnight = new Date(result.now)
        midnight.setHours(24, 0, 0, 0)
        timer = setTimeout(refresh, midnight.getTime() - result.now.getTime())
      } catch {
        if (active) setStreak(null)
      }
    }
    // Let Strict Mode clean up its first effect before dispatching a server action.
    let timer = setTimeout(refresh, 0)
    return () => {
      active = false
      clearTimeout(timer)
    }
  }, [])

  if (streak === undefined) return <StreakSkeleton />
  if (!streak) return <p className="text-ink-secondary">Couldn't load your streak.</p>

  const { now, weeks, workouts } = streak
  const today = (now.getDay() + 6) % 7
  const days = weekdays.map((label, index) => {
    const date = new Date(now)
    date.setDate(now.getDate() + index - today)
    return { label, date, count: workouts.filter(workout => workout.day === index).length }
  })
  const range = new Intl.DateTimeFormat("en-GB", { month: "short", day: "numeric" })

  return (
    <>
      <div className="flex items-center justify-between">
        <span className="flex items-center gap-1.5 text-xl font-bold tracking-tight">
          <Flame aria-hidden className="text-accent" />
          {weeks} {weeks === 1 ? "week" : "weeks"}
        </span>
        <span className="text-xs font-medium text-ink-secondary">
          {range.formatRange(days[0].date, days[6].date)}
        </span>
      </div>
      <ol className="my-4 grid grid-cols-7 text-center text-xs tabular-nums">
        {days.map(({ label, date, count }, index) => (
          <li key={label} aria-current={index === today ? "date" : undefined}>
            <span className="text-ink-secondary">{label}</span>
            <span className={`relative mx-auto mt-1.5 grid size-8 place-items-center rounded-full ${count ? "bg-accent-soft font-bold text-accent-text" : "text-ink-secondary"} ${index === today ? "ring-1 ring-accent" : ""}`}>
              {date.getDate()}
              {count > 0 && <Check aria-hidden className="absolute -right-0.5 -bottom-0.5 size-3.5 rounded-full bg-surface text-accent-text" strokeWidth={3} />}
              <span className="sr-only"> {count} workouts</span>
            </span>
          </li>
        ))}
      </ol>
      {workouts.length ? (
        <ul className="max-h-44 overflow-y-auto border-t border-line pt-2">
          {workouts.map(workout => (
            <li key={workout.id}>
              <Link href={`/activities/${workout.id}`} className="flex gap-3 py-1.5 hover:text-accent-text focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-accent">
                <span className="w-8 shrink-0 font-medium text-ink-secondary">{weekdays[workout.day]}</span>
                <span className="truncate">{workout.title}</span>
              </Link>
            </li>
          ))}
        </ul>
      ) : (
        <p className="font-normal text-ink-secondary">
          Log an activity by Sunday to {weeks ? "extend" : "start"} your streak.
        </p>
      )}
    </>
  )
}
