import { and, eq, gt, ne, sql } from "drizzle-orm"
import { db } from "../db"
import {
  activities, type activitiesType, activityTracks as tracks, personalSegments as segments,
  segmentAttempts as attempts, type SegmentMatch, type SegmentPath, type TimedSection, user,
} from "../schema"
import { workoutTime } from "./workoutTime"

type Transaction = Parameters<Parameters<typeof db.transaction>[0]>[0]
type Matcher = (sections: TimedSection[], path: SegmentPath, distance: number) => SegmentMatch | null
type Define = (sections: TimedSection[], start: number, end: number) =>
  { path: SegmentPath, attempt: SegmentMatch } | null
type Selection = { activityId: string, name: string, startDistance: number, endDistance: number }
export type TimedTrack = { sections: TimedSection[], matchSegment: Matcher }

// Serialise the two ways a match can appear. If a segment and a workout
// arrive together, whichever gets this lock second sees the other's insert.
async function lockOwner(tx: Transaction, userId: string) {
  await tx.select({ id: user.id }).from(user).where(eq(user.id, userId)).for("no key update")
}

function bounds(sections: TimedSection[]) {
  let south = 90e5, north = -90e5, east = -180e5, west = 180e5
  for (const section of sections) {
    for (const [, , lat, lng] of section) {
      south = Math.min(south, lat)
      north = Math.max(north, lat)
      east = Math.max(east, lng)
      west = Math.min(west, lng)
    }
  }
  return { south, north, east, west }
}

export async function storeTimedTrack(tx: Transaction, activity: activitiesType, { sections, matchSegment }: TimedTrack) {
  if (!sections.length) return
  const { activityId, userId, type } = activity
  await lockOwner(tx, userId)
  await tx.insert(tracks).values({ activityId, sections, ...bounds(sections) })
  let after: string | undefined
  const batch = 40
  do {
    const courses = await tx.select({ id: segments.id, path: segments.path, distance: segments.distance })
      .from(activities).innerJoin(segments, eq(segments.sourceId, activities.activityId))
      .where(and(eq(activities.userId, userId), eq(activities.type, type), after ? gt(segments.id, after) : undefined))
      .orderBy(segments.id).limit(batch).for("key share")
    const matches = courses.flatMap(({ id, path, distance }) => {
      const pass = matchSegment(sections, path, distance)
      return pass ? [{ segmentId: id, activityId, ...pass }] : []
    })
    if (matches.length) await tx.insert(attempts).values(matches)
    after = courses.length === batch ? courses[batch - 1].id : undefined
  } while (after)
}

// Reject distant workouts before reading the JSON GPS column. Allow extra
// room for the gate, and don't use a longitude filter across the date line.
function nearStart([lat, lng]: SegmentPath[number]) {
  const width = 20 / Math.cos(lat * Math.PI / 180e5)
  return and(sql`${tracks.north} >= ${Math.floor(lat - 20)} AND ${tracks.south} <= ${Math.ceil(lat + 20)}`,
    Math.abs(lng) + width >= 180e5 ? undefined :
      sql`${tracks.east} >= ${Math.floor(lng - width)} AND ${tracks.west} <= ${Math.ceil(lng + width)}`)
}

export async function createSegment(userId: string, input: Selection, tools: { defineSegment: Define, matchSegment: Matcher }) {
  const { activityId, name, startDistance, endDistance } = input
  const distance = endDistance - startDistance
  return db.transaction(async tx => {
    await lockOwner(tx, userId)
    const [source] = await tx.select({ type: activities.type, sections: tracks.sections })
      .from(activities).innerJoin(tracks, eq(tracks.activityId, activities.activityId))
      .where(and(eq(activities.userId, userId), eq(activities.activityId, activityId), sql`${workoutTime} <= now()`))
      .for("key share")
    if (!source) return null
    const selected = tools.defineSegment(source.sections, startDistance, endDistance)
    if (!selected) return { error: "Choose a continuous section with a clear GPS path." }
    const [existing] = await tx.select({ id: segments.id, name: segments.name }).from(segments)
      .where(and(eq(segments.sourceId, activityId), eq(segments.startDistance, startDistance),
        eq(segments.distance, distance))).for("key share")
    if (existing) return existing.name === name ? { id: existing.id } : { error: "You already saved this section." }

    const { path, attempt } = selected
    const [segment] = await tx.insert(segments).values({ sourceId: activityId, name, startDistance, distance, path })
      .returning({ id: segments.id })
    const segmentId = segment.id
    const fastest = tools.matchSegment(source.sections, path, distance)
    await tx.insert(attempts).values({ activityId, segmentId,
      ...(fastest && fastest.duration < attempt.duration ? fastest : attempt) })

    // Compare older imports too, in small batches so even long recordings
    // don't require materialising an athlete's history in memory.
    const batch = 8
    let after: string | undefined
    do {
      const candidates = await tx.select({ id: tracks.activityId, sections: tracks.sections })
        .from(activities).innerJoin(tracks, eq(tracks.activityId, activities.activityId))
        .where(and(eq(activities.userId, userId), eq(activities.type, source.type),
          ne(tracks.activityId, activityId), nearStart(path[0]), after ? gt(tracks.activityId, after) : undefined))
        .orderBy(tracks.activityId).limit(batch).for("key share")
      const matches = candidates.flatMap(({ id, sections }) => {
        const pass = tools.matchSegment(sections, path, distance)
        return pass ? [{ activityId: id, segmentId, ...pass }] : []
      })
      if (matches.length) await tx.insert(attempts).values(matches)
      after = candidates.length === batch ? candidates[batch - 1].id : undefined
    } while (after)
    return { id: segmentId }
  })
}
