import { useEffect, useSyncExternalStore } from "react"
import type { ActivityCardType } from "@repo/types"
import { authClient } from "@/lib/auth-client"
import { clearStreak } from "@/lib/streakCache"
import { API_URL } from "@/lib/env"

const PAGE_SIZE = 5

type Feed = {
  userId: string | undefined
  activities: ActivityCardType[]
  revision: number
  nextPage: number
  hasMore: boolean
  request: "initial" | "refresh" | "more" | null
  error: string | null
}

const EMPTY_FEED: Feed = {
  userId: undefined,
  activities: [],
  revision: 0,
  nextPage: 0,
  hasMore: false,
  request: null,
  error: null,
}

let feed = EMPTY_FEED
const listeners = new Set<() => void>()

function subscribe(listener: () => void) {
  listeners.add(listener)
  return () => { listeners.delete(listener) }
}

function setFeed(next: Feed) {
  feed = next
  for (const listener of listeners) listener()
}

// The dashboard unmounts on sign-out, so its effects cannot clear module state.
authClient.$store.atoms.session.subscribe(({ data }) => {
  if (feed.userId && data?.user.id !== feed.userId) {
    clearStreak()
    setFeed(EMPTY_FEED)
  }
})

async function fetchPage(userId: string, request: NonNullable<Feed["request"]>) {
  const previous = feed.userId === userId ? feed : EMPTY_FEED
  if (request === "more" && (previous.request || !previous.hasMore)) return

  if (request === "refresh") {
    clearStreak()
  }
  const page = request === "more" ? previous.nextPage : 0
  const revision = request === "refresh" ? previous.revision + 1 : previous.revision
  const pending: Feed = { ...previous, userId, request, revision, error: null }
  setFeed(pending)

  try {
    const response = await authClient.$fetch<ActivityCardType[]>(
      `${API_URL}/api/activities?page=${page}&limit=${PAGE_SIZE}`,
    )
    if (feed !== pending) return
    if (response.error || !response.data || response.data.some((activity) => activity.userId !== userId)) {
      throw new Error("Could not load activities.")
    }

    const activities = page === 0 ? [] : previous.activities
    const ids = new Set(activities.map((activity) => activity.activityId))
    setFeed({
      ...pending,
      activities: [...activities, ...response.data.filter((activity) => !ids.has(activity.activityId))],
      nextPage: page + 1,
      hasMore: response.data.length === PAGE_SIZE,
      request: null,
    })
  } catch {
    if (feed !== pending) return
    setFeed({
      ...pending,
      request: null,
      error: "We couldn't load your activities. Check your connection and try again.",
    })
  }
}

export function invalidateActivitiesCache(userId: string) {
  if (feed.userId !== userId) return
  // A publish or delete shifts the offsets. Start again at the first page.
  setFeed({ ...feed, hasMore: false, nextPage: 0 })
  void fetchPage(userId, "refresh")
}

export function removeActivityFromCache(userId: string, activityId: string) {
  if (feed.userId !== userId) return
  setFeed({ ...feed, activities: feed.activities.filter((activity) => activity.activityId !== activityId) })
  invalidateActivitiesCache(userId)
}

const getSnapshot = () => feed

const getRevision = () => feed.revision
export function useActivityRevision() {
  return useSyncExternalStore(subscribe, getRevision, getRevision)
}

export function useActivities(userId: string | undefined) {
  const snapshot = useSyncExternalStore(subscribe, getSnapshot, getSnapshot)
  const current = snapshot.userId === userId ? snapshot : EMPTY_FEED

  useEffect(() => {
    if (userId && feed.userId !== userId) void fetchPage(userId, "initial")
  }, [userId])

  return {
    revision: current.revision,
    activities: current.activities,
    isLoading: !!userId && (current.userId !== userId || current.request === "initial"),
    refreshing: current.request === "refresh",
    loadingMore: current.request === "more",
    hasMore: current.hasMore,
    error: current.error,
    refetch: () => {
      if (userId && feed.userId === userId && (!feed.request || feed.request === "more")) void fetchPage(userId, "refresh")
    },
    loadMore: () => {
      if (userId) void fetchPage(userId, "more")
    },
  }
}
