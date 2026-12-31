import { and, eq, gt, sql } from "drizzle-orm"
import { db } from "../db"
import { activities, activityRatings, type WeeklyGoal, weeklyGoals } from "../schema"
import { workoutTime } from "./workoutTime"

export async function saveGoal(userId: string, goal: WeeklyGoal & { timeZone: string }, now = new Date()) {
  const { week, sport, metric, target, timeZone } = goal
  // The caller sends the Monday it actually saw. A stale form can never
  // rewrite a completed week, including after a time zone change.
  const result = await db.execute<WeeklyGoal>(sql`
    WITH calendar AS (
      SELECT date_trunc('week', ${now.toISOString()}::timestamptz AT TIME ZONE ${timeZone})::date AS monday
    )
    INSERT INTO ${weeklyGoals} (user_id, sport, effective_week, metric, target)
    SELECT ${userId}, ${sport}, ${week}::date, ${metric}, ${target}
    FROM calendar WHERE ${week}::date IN (monday, monday + 7)
    ON CONFLICT (user_id, sport, effective_week)
    DO UPDATE SET metric = excluded.metric, target = excluded.target
    RETURNING sport, effective_week::text AS week, metric, target
  `)
  return result.rows[0] ?? null
}

function ratedActivity(userId: string, activityId: string) {
  return and(eq(activities.activityId, activityId), eq(activities.userId, userId),
    gt(activities.duration, 0), sql`${workoutTime} <= now()`)
}

export async function getRating(userId: string, activityId: string) {
  const [result] = await db.select({ rating: activityRatings.rating })
    .from(activities).leftJoin(activityRatings, eq(activities.activityId, activityRatings.activityId))
    .where(ratedActivity(userId, activityId))
  return result ?? null
}

export async function saveRating(userId: string, activityId: string, rating: number | null) {
  return db.transaction(async tx => {
    const [activity] = await tx.select({ id: activities.activityId }).from(activities)
      .where(ratedActivity(userId, activityId)).for("update")
    if (!activity) return null
    if (rating === null) {
      await tx.delete(activityRatings).where(eq(activityRatings.activityId, activity.id))
    } else {
      await tx.insert(activityRatings).values({ activityId: activity.id, rating })
        .onConflictDoUpdate({ target: activityRatings.activityId, set: { rating } })
    }
    return { rating }
  })
}
