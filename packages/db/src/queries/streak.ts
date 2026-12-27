import { sql } from "drizzle-orm"
import { db } from "../db"
import { activities } from "../schema"

type Workout = { id: string, title: string, type: typeof activities.$inferSelect.type, day: number }

export async function getWeeklyStreak(userId: string, timeZone: string, now = new Date()) {
  // Drizzle writes start times as UTC. Legacy undated rows use the database's
  // local creation timestamp. Compare calendar dates so DST cannot shorten a week.
  const result = await db.execute<{ weeksAgo: number, workouts: Workout[] | null }>(sql`
    WITH local_times AS (
      SELECT activity_id, title, type,
        coalesce(start_time AT TIME ZONE 'UTC', created_at::timestamptz) AS started
      FROM ${activities}
      WHERE user_id = ${userId}
    ), dates AS (
      SELECT *, started AT TIME ZONE ${timeZone} AS local_start,
        date_trunc('week', ${now.toISOString()}::timestamptz AT TIME ZONE ${timeZone}) AS monday
      FROM local_times
      WHERE started <= ${now.toISOString()}::timestamptz
    )
    SELECT (monday::date - date_trunc('week', local_start)::date) / 7 AS "weeksAgo",
      json_agg(json_build_object(
        'id', activity_id, 'type', type, 'title', coalesce(nullif(title, ''), initcap(type::text)),
        'day', extract(isodow FROM local_start) - 1
      ) ORDER BY started DESC) FILTER (WHERE local_start >= monday) AS workouts
    FROM dates
    GROUP BY 1 ORDER BY 1
  `)

  const workouts = result.rows[0]?.workouts ?? []
  // An open week has until Sunday night to extend last week's streak.
  let expected = workouts.length ? 0 : 1
  let weeks = 0
  for (const row of result.rows) {
    if (row.weeksAgo !== expected) break
    weeks++
    expected++
  }
  return { weeks, workouts }
}
