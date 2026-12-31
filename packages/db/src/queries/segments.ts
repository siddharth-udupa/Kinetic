import { and, eq, exists, sql } from "drizzle-orm"
import { db } from "../db"
import {
  activities, activityTracks as tracks, personalSegments as segments, segmentAttempts as attempts,
  type SegmentMatch, type SegmentPath, type TimedSection,
} from "../schema"
import { workoutTime } from "./workoutTime"

const pageSize = 12

// A trace is relative to its first fix. Neither the timing stream nor the
// absolute coordinates are needed for drawing a preview on the phone.
function trace(path: SegmentPath) {
  const [lat, lng] = path[0]
  const scale = Math.cos(lat * Math.PI / 180e5)
  return path.map(([y, x]) => [
    Math.round(((x - lng + 540e5) % 360e5 - 180e5) * scale), Math.round(lat - y),
  ] as [number, number])
}

export async function getSegmentTrack(userId: string, { activityId, part }: { activityId: string, part: number }) {
  const [row] = await db.select({
    title: activities.title,
    total: sql<number>`jsonb_array_length(${tracks.sections})`,
    section: sql<TimedSection | null>`${tracks.sections} -> ${part}::int`,
  }).from(activities).innerJoin(tracks, eq(tracks.activityId, activities.activityId))
    .where(and(eq(activities.userId, userId), eq(activities.activityId, activityId), sql`${workoutTime} <= now()`))
  if (!row?.section) return null
  const { section, title, total } = row
  const first = section[0][0]
  const last = section[section.length - 1][0]
  const step = Math.max(1, (last - first) / 500)
  const sample = [section[0]]
  for (const point of section) {
    if (point[0] < last && point[0] >= sample[sample.length - 1][0] + step) sample.push(point)
  }
  sample.push(section[section.length - 1])
  return { title, total, part, distances: sample.map(p => p[0]), trace: trace(sample.map(p => [p[2], p[3]])) }
}

type SegmentRow = {
  id: string, name: string, sourceId: string, type: typeof activities.$inferSelect.type,
  distance: number, best: number, count: number, path: SegmentPath, created: string,
  attempt: (SegmentMatch & { rank: number }) | null, total: number | null,
}

type SegmentQuery = { activityId?: string, cursor?: { started: string, id: string } }

// Filter by workout after ranking so its time can be compared to all of
// the athlete's passes. Only fetch the paths of the requested page.
export async function getSegments(userId: string, { activityId, cursor }: SegmentQuery) {
  const result = await db.execute<SegmentRow>(sql`
    WITH ranked AS (
      SELECT segment_id, activity_id, a.duration AS seconds, start_distance, end_distance,
        min(a.duration) OVER w AS best, count(*) OVER w AS passes,
        rank() OVER (w ORDER BY a.duration) AS position,
        row_number() OVER (w ORDER BY a.duration, activity_id) AS n
      FROM ${activities} JOIN ${attempts} a USING (activity_id)
      WHERE user_id = ${userId} AND ${workoutTime} <= now()
      WINDOW w AS (PARTITION BY segment_id)
    ), page AS (
      SELECT segment_id, source_id AS "sourceId", name, type, s.distance, created, best, passes::int AS count,
        ${activityId ? sql`json_build_object('startDistance', r.start_distance, 'endDistance', r.end_distance,
          'duration', seconds, 'rank', position)` : sql`NULL`} AS attempt,
        ${cursor ? sql`NULL` : sql`(count(*) OVER ())::int`} AS total
      FROM ranked r JOIN ${segments} s USING (segment_id) JOIN ${activities} ON activities.activity_id = s.source_id
      WHERE user_id = ${userId} AND ${workoutTime} <= now()
        AND ${activityId ? sql`r.activity_id = ${activityId}::uuid` : sql`r.n = 1`}
        ${cursor ? sql`AND (created, segment_id) < (${cursor.started}::timestamptz, ${cursor.id}::uuid)` : sql.empty()}
      ORDER BY created DESC, segment_id DESC LIMIT ${pageSize + 1}
    )
    SELECT p.segment_id AS id, p."sourceId", p.name, p.type, p.distance, best, count, attempt, total, s.path,
      to_char(p.created AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"') AS created
    FROM page p JOIN ${segments} s USING (segment_id) ORDER BY p.created DESC, segment_id DESC
  `)
  const last = result.rows[pageSize - 1]
  return {
    total: cursor ? null : result.rows[0]?.total ?? 0,
    items: result.rows.slice(0, pageSize).map(({ total: _total, created: _created, path, ...row }) => {
      const step = Math.ceil(path.length / 90)
      return { ...row, trace: trace(path.filter((_, i) => i % step === 0 || i === path.length - 1)) }
    }),
    next: result.rows.length > pageSize ? `${last.created}_${last.id}` : null,
  }
}

type AttemptsQuery = { id: string, timeZone: string, cursor?: { duration: number, id: string } }
type AttemptRow = SegmentMatch & {
  id: string, title: string, date: string, uploadDate: boolean, rank: number, total: number,
}

export async function getSegmentAttempts(userId: string, { id, timeZone, cursor }: AttemptsQuery) {
  const result = await db.execute<AttemptRow>(sql`
    WITH ranked AS (
      SELECT activity_id AS id, title, start_time IS NULL AS "uploadDate",
        (${workoutTime} AT TIME ZONE ${timeZone})::date::text AS date,
        a.start_distance AS "startDistance", a.end_distance AS "endDistance", a.duration,
        (rank() OVER (ORDER BY a.duration))::int AS rank, (count(*) OVER ())::int AS total
      FROM ${activities} JOIN ${attempts} a USING (activity_id)
      WHERE user_id = ${userId} AND ${workoutTime} <= now() AND a.segment_id = ${id}::uuid
        AND EXISTS (SELECT 1 FROM ${segments} s JOIN ${activities} ON source_id = activity_id
          WHERE s.segment_id = a.segment_id AND user_id = ${userId} AND ${workoutTime} <= now())
    )
    SELECT * FROM ranked
    ${cursor ? sql`WHERE (duration, id) > (${cursor.duration}::int, ${cursor.id}::uuid)` : sql.empty()}
    ORDER BY duration, id LIMIT ${pageSize + 1}
  `)
  if (!cursor && !result.rows.length) return null
  const last = result.rows[pageSize - 1]
  return {
    total: cursor ? null : result.rows[0].total,
    items: result.rows.slice(0, pageSize).map(({ total: _total, ...row }) => row),
    next: result.rows.length > pageSize ? `${last.duration}_${last.id}` : null,
  }
}

export async function deleteSegment(userId: string, { id }: { id: string }) {
  const [deleted] = await db.delete(segments).where(and(eq(segments.id, id),
    exists(db.select({ id: activities.activityId }).from(activities)
      .where(and(eq(activities.userId, userId), eq(activities.activityId, segments.sourceId))))))
    .returning({ id: segments.id })
  return deleted ?? null
}
