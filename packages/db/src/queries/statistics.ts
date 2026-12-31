import { sql } from "drizzle-orm"
import { db } from "../db"
import { activities, type athleteGear, personalSegments, plannedRoutes } from "../schema"
import { recentGear } from "./gear"
import { workoutTime } from "./workoutTime"

type SportTotals = {
  type: typeof activities.$inferSelect.type
  count: number
  timed: number
  distance: number
  duration: number
  gain: number
}

type Statistics = {
  currentMonth: string
  year: string
  previousYear: string | null
  nextYear: string | null
  months: (SportTotals & { month: string })[]
  lifetime: SportTotals[]
  routes: number
  segments: number
  gear: (Pick<typeof athleteGear.$inferSelect, "kind" | "name" | "retired"> & { distance: number }) | null
}

export async function getProfileStatistics(
  userId: string, { timeZone, year }: { timeZone: string, year?: string }, now = new Date(),
) {
  const instant = now.toISOString()
  // One owner scan. Only the selected year's occupied months leave the
  // database, with adjacent years so a long gap needs just one tap.
  const result = await db.execute<Statistics>(sql`
    WITH calendar AS (
      SELECT to_char(${instant}::timestamptz AT TIME ZONE ${timeZone}, 'YYYY-MM') AS current_month
    ), bounds AS (
      SELECT current_month, least(${year ?? null}::text, left(current_month, 4)) AS selected_year
      FROM calendar
    ), history AS (
      SELECT to_char(${workoutTime} AT TIME ZONE ${timeZone}, 'YYYY-MM') AS month,
        type, distance, duration, elevation_gain
      FROM ${activities}
      WHERE user_id = ${userId} AND ${workoutTime} <= ${instant}::timestamptz
    ), totals AS (
      SELECT month, type, count(*) AS count, count(*) FILTER (WHERE duration > 0) AS timed,
        sum(distance) AS distance, sum(duration) AS duration, sum(greatest(elevation_gain, 0)) AS gain
      FROM history
      GROUP BY GROUPING SETS ((month, type), (type))
    )
    SELECT current_month AS "currentMonth", selected_year AS year,
      (SELECT max(left(month, 4)) FROM totals WHERE left(month, 4) < selected_year) AS "previousYear",
      CASE WHEN selected_year < left(current_month, 4) THEN coalesce(
        (SELECT min(left(month, 4)) FROM totals WHERE left(month, 4) > selected_year),
        left(current_month, 4)
      ) END AS "nextYear",
      coalesce((SELECT json_agg(totals ORDER BY month, type) FROM totals
        WHERE left(month, 4) = selected_year), '[]') AS months,
      coalesce((SELECT json_agg(to_jsonb(totals) - 'month' ORDER BY type)
        FROM totals WHERE month IS NULL), '[]') AS lifetime,
      (SELECT count(*)::int FROM ${plannedRoutes} WHERE user_id = ${userId}) AS routes,
      (SELECT count(*)::int FROM ${activities} JOIN ${personalSegments} ON source_id = activity_id
        WHERE user_id = ${userId} AND ${workoutTime} <= ${instant}::timestamptz) AS segments,
      ${recentGear(userId, instant)} AS gear
    FROM bounds
  `)
  return result.rows[0]
}
