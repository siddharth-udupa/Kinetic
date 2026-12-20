import type { WeeklyStreak } from "@repo/types"

const FRESH_MS = 5 * 60 * 1000

// One entry for the active account. Dropping the entry also detaches a pending
// read so its eventual response cannot replace a newer one.
type Entry = {
  userId: string
  zone: string
  day: string
  promise: Promise<WeeklyStreak>
  expires: number
}

let entry: Entry | undefined

export function clearStreak() {
  entry = undefined
}

export function readStreak(userId: string, zone: string, fetchStreak: () => Promise<WeeklyStreak>) {
  const now = Date.now()
  const day = new Date(now).toDateString()
  if (entry && entry.userId === userId && entry.zone === zone && entry.day === day && now < entry.expires) {
    return entry.promise
  }

  const promise = fetchStreak()
  entry = { userId, zone, day, promise, expires: Infinity }
  promise.then(streak => {
    if (entry?.promise !== promise) return
    // A request spanning midnight must not keep yesterday's header alive.
    entry.expires = new Date(streak.now).toDateString() === day ? Date.now() + FRESH_MS : 0
  }, () => {
    if (entry?.promise === promise) clearStreak()
  })
  return promise
}
