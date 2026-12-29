import { eq, sql } from "drizzle-orm"
import { db } from "../db"
import {
  activities, activityGear, activityRatings, activityTracks, athleteFollows, athleteGear, athleteProfiles,
  user, type WeeklyGoal, weeklyGoals,
} from "../schema"
import { workoutTime } from "./workoutTime"

type Sport = typeof activities.$inferSelect.type

export async function getProfileHeader(userId: string, now = new Date()) {
  const [profile] = await db.select({
    id: user.id,
    name: sql<string>`coalesce(${athleteProfiles.name}, ${user.name})`,
    username: user.username,
    bio: sql<string>`coalesce(${athleteProfiles.bio}, '')`,
    image: sql<string | null>`CASE WHEN ${athleteProfiles.hideAccountPhoto} THEN ${athleteProfiles.avatar}
      ELSE ${user.image} END`,
    hasAvatar: sql<boolean>`${athleteProfiles.avatar} IS NOT NULL`,
    revision: sql<number>`coalesce(${athleteProfiles.revision}, 0)`,
    shareId: athleteProfiles.shareId,
    followers: sql<number>`(SELECT count(*)::int FROM ${athleteFollows} f
      JOIN ${athleteProfiles} p ON p.user_id = f.follower_id
      WHERE f.target_id = ${user.id} AND p.share_id IS NOT NULL)`,
    following: sql<number>`(SELECT count(*)::int FROM ${athleteFollows} f
      JOIN ${athleteProfiles} p ON p.user_id = f.target_id
      WHERE f.follower_id = ${user.id} AND p.share_id IS NOT NULL)`,
    activityCount: sql<number>`(SELECT count(*)::int FROM ${activities}
      WHERE ${activities.userId} = ${user.id} AND ${workoutTime} <= ${now.toISOString()}::timestamptz)`,
  }).from(user).leftJoin(athleteProfiles, eq(athleteProfiles.userId, user.id)).where(eq(user.id, userId))
  return profile ?? null
}

type ProfileEdit = {
  name: string
  username: string | null
  previousUsername: string | null
  bio: string
  revision: number
  avatar?: string | null
}

export async function editProfile(userId: string, edit: ProfileEdit) {
  return db.transaction(async tx => {
    // Lock the account first, including on the first edit when there is no
    // profile row yet. Account settings can change the username independently.
    const [owner] = await tx.select({ username: user.username }).from(user).where(eq(user.id, userId)).for("update")
    if (!owner) return null
    const [current] = await tx.select({ revision: athleteProfiles.revision }).from(athleteProfiles)
      .where(eq(athleteProfiles.userId, userId))
    if ((current?.revision ?? 0) !== edit.revision || owner.username !== edit.previousUsername) return "stale"
    if (edit.username !== owner.username) {
      await tx.update(user).set({ username: edit.username, updatedAt: new Date() }).where(eq(user.id, userId))
    }
    const fields = {
      name: edit.name, bio: edit.bio, revision: edit.revision + 1,
      ...(edit.avatar === undefined ? {} : { avatar: edit.avatar, hideAccountPhoto: true }),
    }
    await tx.insert(athleteProfiles).values({ userId, ...fields })
      .onConflictDoUpdate({ target: athleteProfiles.userId, set: fields })
    return { revision: fields.revision }
  })
}

type DayGroup = {
  date: string
  type: Sport
  count: number
  timed: number
  rated: number
  effortSeconds: number
  distance: number
  duration: number
  gain: number
}

export async function getProgress(userId: string, timeZone: string, now = new Date()) {
  // Send only occupied days. This bounds the response to 84 groups per sport
  // regardless of the number of activities or points recorded.
  const result = await db.execute<{ today: string, firstMonday: string, groups: DayGroup[], goals: WeeklyGoal[] }>(sql`
    WITH calendar AS (
      SELECT (${now.toISOString()}::timestamptz AT TIME ZONE ${timeZone})::date AS today
    ), bounds AS (
      SELECT today, date_trunc('week', today)::date - 77 AS first_monday FROM calendar
    ), daily AS (
      SELECT (${workoutTime} AT TIME ZONE ${timeZone})::date AS date, type,
        count(*) AS count, count(*) FILTER (WHERE duration > 0) AS timed,
        count(rating) FILTER (WHERE duration > 0) AS rated,
        coalesce(sum(duration::bigint * rating) FILTER (WHERE duration > 0), 0) AS "effortSeconds",
        sum(distance) AS distance, sum(duration) AS duration,
        sum(greatest(elevation_gain, 0)) AS gain
      FROM ${activities} LEFT JOIN ${activityRatings} USING (activity_id), bounds
      WHERE user_id = ${userId} AND ${workoutTime} <= ${now.toISOString()}::timestamptz
        AND (${workoutTime} AT TIME ZONE ${timeZone})::date >= first_monday
      GROUP BY 1, 2
    ), goals AS (
      SELECT DISTINCT ON (sport, effective_week > first_monday + 77)
        sport, effective_week::text AS week, metric, target
      FROM ${weeklyGoals}, bounds
      WHERE user_id = ${userId} AND effective_week <= first_monday + 84
      ORDER BY sport, effective_week > first_monday + 77, effective_week DESC
    )
    SELECT today::text, first_monday::text AS "firstMonday",
      coalesce((SELECT json_agg(goals ORDER BY week DESC, sport) FROM goals), '[]') AS goals,
      coalesce((SELECT json_agg(daily ORDER BY date, type) FROM daily), '[]') AS groups
    FROM bounds
  `)
  return { ...result.rows[0], timeZone, now: now.getTime() }
}

type HistoryFilters = {
  timeZone: string
  sport?: Sport
  week?: string
  day?: string
  month?: string
  segmentReady?: "1"
  gearId?: string
  q?: string
  cursor?: { started: string, id: string }
}

type HistoryRow = {
  id: string
  title: string
  type: Sport
  started: string
  uploadDate: boolean
  distance: number
  duration: number
  gain: number
  total: number | null
}

const pageSize = 12

export async function getProfileActivities(userId: string, filters: HistoryFilters, now = new Date()) {
  const { timeZone, sport, week, day, month, q, cursor } = filters
  const date = sql`(${workoutTime} AT TIME ZONE ${timeZone})::date`
  const gear = filters.gearId
  const results = await db.execute<HistoryRow>(sql`
    SELECT activity_id AS id, title, type, start_time IS NULL AS "uploadDate",
      to_char(${workoutTime} AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"') AS started,
      distance, duration, greatest(elevation_gain, 0) AS gain,
      ${cursor ? sql`NULL` : sql`(count(*) OVER ())::int`} AS total
    FROM ${activities}
    WHERE user_id = ${userId} AND ${workoutTime} <= ${now.toISOString()}::timestamptz
      ${sport ? sql`AND type = ${sport}` : sql.empty()}
      ${filters.segmentReady ? sql`AND EXISTS (
        SELECT 1 FROM ${activityTracks} t WHERE t.activity_id = ${activities.activityId}
      )` : sql.empty()}
      ${!gear ? sql.empty() : gear === "none" ? sql`AND NOT EXISTS (
        SELECT 1 FROM ${activityGear} l WHERE l.activity_id = ${activities.activityId}
      )` : sql`AND EXISTS (
        SELECT 1 FROM ${activityGear} l JOIN ${athleteGear} g USING (gear_id)
        WHERE l.activity_id = ${activities.activityId} AND g.gear_id = ${gear}::uuid AND g.user_id = ${userId}
      )`}
      ${week ? sql`AND ${date} BETWEEN ${week}::date AND ${week}::date + 6` : sql.empty()}
      ${day ? sql`AND ${date} = ${day}::date` : sql.empty()}
      ${month ? sql`AND date_trunc('month', ${date}::timestamp) = ${`${month}-01`}::date` : sql.empty()}
      ${q ? sql`AND strpos(lower(concat_ws(' ', title, description, location)), lower(${q})) > 0` : sql.empty()}
      ${cursor ? sql`AND (${workoutTime}, activity_id) < (${cursor.started}::timestamptz, ${cursor.id}::uuid)` : sql.empty()}
    ORDER BY ${workoutTime} DESC, activity_id DESC
    LIMIT ${pageSize + 1}
  `)

  // Preserve microseconds for undated rows. Millisecond JS Dates can skip
  // workouts on a cursor boundary, even with a UUID tie-breaker.
  const last = results.rows[pageSize - 1]
  return {
    total: cursor ? null : results.rows[0]?.total ?? 0,
    items: results.rows.slice(0, pageSize).map(({ total: _total, ...row }) => row),
    next: results.rows.length > pageSize ? `${last.started}_${last.id}` : null,
  }
}
