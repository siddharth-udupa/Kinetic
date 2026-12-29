import { sql } from "drizzle-orm"
import { db } from "../db"
import { activities, activityEfforts } from "../schema"
import { workoutTime } from "./workoutTime"

type RankedEffort = {
  activityId: string
  type: typeof activities.$inferSelect.type
  title: string
  date: string
  uploadDate: boolean
  kind: "timed" | "longest" | "climb"
  rank: number
  distance: number
  startDistance: number
  value: number
}

export async function getPersonalRecords(
  userId: string, { timeZone, activityId }: { timeZone: string, activityId?: string }, now = new Date(),
) {
  // Rank one result per activity and event. Filtering by activity happens
  // *after* ranking so the detail view always shows a genuine lifetime rank.
  const result = await db.execute<RankedEffort>(sql`
    WITH owned AS (
      SELECT activity_id, type, title, distance, elevation_gain, start_time IS NULL AS undated,
             ${workoutTime} AS started
      FROM ${activities}
      WHERE user_id = ${userId} AND ${workoutTime} <= ${now.toISOString()}::timestamptz
    ), candidates AS (
      SELECT activity_id, type, started, 'longest' AS kind, 0 AS target, 0 AS offset_m, distance AS value
        FROM owned WHERE distance > 0
      UNION ALL
      SELECT activity_id, type, started, 'climb', 0, 0, elevation_gain
        FROM owned WHERE elevation_gain > 0
      UNION ALL
      SELECT activity_id, type, started, 'timed', e.distance, e.start_distance, e.duration
        FROM owned JOIN ${activityEfforts} e USING (activity_id)
    ), ranked AS (
      SELECT *, (row_number() OVER (
        PARTITION BY type, kind, target
        ORDER BY CASE WHEN kind = 'timed' THEN value ELSE -value END, started, activity_id
      ))::int AS rank
      FROM candidates
    )
    SELECT activity_id AS "activityId", r.type, o.title, (r.started AT TIME ZONE ${timeZone})::date::text AS date,
           undated AS "uploadDate", kind, rank, target AS distance, offset_m AS "startDistance", value
    FROM ranked r JOIN owned o USING (activity_id)
    WHERE ${activityId ? sql`activity_id = ${activityId}::uuid` : sql`rank <= 3`}
    ORDER BY r.type, target, kind DESC, rank
  `)
  return result.rows
}

type RecentRun = {
  activityId: string
  date: string
  distance: number
  duration: number
  title: string
}

export async function getRecentRuns(userId: string, timeZone: string, now = new Date()) {
  // Take the best qualifying effort per *local date*, so importing the same
  // track twice cannot create another observation for the estimate.
  const result = await db.execute<RecentRun>(sql`
    WITH timed AS (
      SELECT activity_id, (${workoutTime} AT TIME ZONE ${timeZone})::date AS day,
             e.distance, e.duration, title
      FROM ${activities} JOIN ${activityEfforts} e USING (activity_id)
      WHERE user_id = ${userId} AND type = 'run' AND start_time IS NOT NULL
        AND ${workoutTime} <= ${now.toISOString()}::timestamptz AND e.distance IN (5000, 10000)
    ), daily AS (
      SELECT DISTINCT ON (distance, day) * FROM timed
      WHERE day >= (${now.toISOString()}::timestamptz AT TIME ZONE ${timeZone})::date - 89
      ORDER BY distance, day, duration, activity_id
    ), recent AS (
      SELECT *, row_number() OVER (PARTITION BY distance ORDER BY day DESC) AS position FROM daily
    )
    SELECT activity_id AS "activityId", day::text AS date, distance, duration, title
    FROM recent WHERE position <= 12 ORDER BY distance, day DESC
  `)
  return result.rows
}
