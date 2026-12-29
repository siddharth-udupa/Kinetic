import type {
  activityStreamsInsertType,
  ActivityType,
  getActivitiesByUser,
  getWeeklyStreak,
  getProfileHeader,
  getSharedAthlete,
  getFollows,
  getActivityPhotos,
  getProfileActivities,
  getProfileStatistics,
  getSegments,
  getSegmentAttempts,
  getSegmentTrack,
  getGearItem,
  getPersonalRecords,
  getRecentRuns,
  getProgress,
} from "@repo/db"

/** Feed projection shared by server rendering and the mobile client. */
export type ActivityCardType = Awaited<ReturnType<typeof getActivitiesByUser>>[number]
export type WeeklyStreak = Awaited<ReturnType<typeof getWeeklyStreak>> & { now: number }
export type ProfileHeader = NonNullable<Awaited<ReturnType<typeof getProfileHeader>>>
export type SharedAthlete = NonNullable<Awaited<ReturnType<typeof getSharedAthlete>>>
export type FollowListItem = Awaited<ReturnType<typeof getFollows>>["items"][number]
export type ActivityThumbnail = Awaited<ReturnType<typeof getActivityPhotos>>["items"][number]
export type ProfileHistory = Awaited<ReturnType<typeof getProfileActivities>>
export type ProfileStatistics = Awaited<ReturnType<typeof getProfileStatistics>>
export type PersonalSegment = Awaited<ReturnType<typeof getSegments>>["items"][number]
export type SegmentAttempt = NonNullable<Awaited<ReturnType<typeof getSegmentAttempts>>>["items"][number]
export type SegmentTrack = NonNullable<Awaited<ReturnType<typeof getSegmentTrack>>>
export type GearItem = NonNullable<Awaited<ReturnType<typeof getGearItem>>>
export type GearKind = GearItem["kind"]
export type PersonalRecord = Awaited<ReturnType<typeof getPersonalRecords>>[number]
export type RecentRun = Awaited<ReturnType<typeof getRecentRuns>>[number]
export type ProfileProgress = Awaited<ReturnType<typeof getProgress>>

export type ActivityStreams = Omit<activityStreamsInsertType, "id" | "activityId" | "createdAt">

export type { ActivityDetailsType, ActivityEffortInput, SegmentMatch, SegmentPath, TimedSection, WeeklyGoal } from "@repo/db"

export const MIN_SEGMENT_METRES = 200
export const MAX_SEGMENT_METRES = 10_000

export type ActivityPoint = {
  latitude: number
  longitude: number
  altitude: number | null
  speed: number | null
  accuracy: number | null
  timestamp: number
  /** Cumulative paused time, set only on the first fix of a resumed segment. */
  pausedDurationMs?: number
}

export type ActivitySummary = {
  id: string
  type: ActivityTypes
  title: string
  description?: string
  startedAt: number
  endedAt?: number
  distanceMeters: number
  durationSeconds: number
  movingTimeSeconds: number
  avgSpeedMps: number
  maxSpeedMps: number
  points: ActivityPoint[]
}

// Derived from the drizzle pgEnum, a type-only import so nothing pulls `pg` into
// client bundles. Keeps the union from drifting from the Postgres enum.
export type ActivityTypes = (typeof ActivityType.enumValues)[number]

/** Runtime-safe list mirroring {@link ActivityTypes}, for validation schemas. */
export const ACTIVITY_TYPES = [
  "run",
  "walk",
  "ride",
  "hike",
  "swim",
] as const satisfies readonly ActivityTypes[]
