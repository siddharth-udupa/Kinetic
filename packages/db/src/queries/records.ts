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
