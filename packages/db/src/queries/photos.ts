import { createHash } from "node:crypto"
import { and, eq, exists, sql } from "drizzle-orm"
import { db } from "../db"
import { activities, activityPhotos as photos } from "../schema"
import { workoutTime } from "./workoutTime"

type PhotoKey = { id: string, activityId: string }
type PhotoPage = {
  activityId?: string
  cursor?: { started: string, uploaded: string, id: string }
}
type Row = PhotoKey & { title: string, thumbnail: Buffer, started: string, uploaded: string, total: number | null }

const pageSize = 12
const jpeg = (bytes: Buffer) => `data:image/jpeg;base64,${bytes.toString("base64")}`

function ownedWorkout(userId: string, activityId?: string) {
  return and(eq(activities.userId, userId), sql`${workoutTime} <= now()`,
    activityId ? eq(activities.activityId, activityId) : undefined)
}

export async function canAddPhoto(userId: string, activityId: string) {
  const [workout] = await db.select({ id: activities.activityId }).from(activities)
    .where(ownedWorkout(userId, activityId))
  return !!workout
}

export async function addActivityPhoto(userId: string, activityId: string, photo: { image: Buffer, thumbnail: Buffer }) {
  const digest = createHash("sha256").update(photo.image).digest("hex")
  return db.transaction(async tx => {
    // Recheck after decoding. The owner could have deleted this workout
    // while the image was being processed.
    const [workout] = await tx.select({ id: activities.activityId }).from(activities)
      .where(ownedWorkout(userId, activityId)).for("share")
    if (!workout) return null
    const [created] = await tx.insert(photos).values({ activityId, digest, ...photo })
      .onConflictDoNothing({ target: [photos.activityId, photos.digest] }).returning({ id: photos.id })
    return { added: !!created }
  })
}

export async function getActivityPhotos(userId: string, { activityId, cursor }: PhotoPage) {
  // Order by the workout, then upload instant. Keep both timestamps at
  // database precision and only transfer thumbnails for the requested page.
  const result = await db.execute<Row>(sql`
    SELECT photo_id AS id, activity_id AS "activityId", title, thumbnail,
      to_char(${workoutTime} AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"') AS started,
      to_char(uploaded AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"') AS uploaded,
      ${cursor ? sql`NULL` : sql`(count(*) OVER ())::int`} AS total
    FROM ${activities} JOIN ${photos} USING (activity_id)
    WHERE ${ownedWorkout(userId, activityId)}
      ${cursor ? sql`AND (${workoutTime}, uploaded, photo_id)
        < (${cursor.started}::timestamptz, ${cursor.uploaded}::timestamptz, ${cursor.id}::uuid)` : sql.empty()}
    ORDER BY ${workoutTime} DESC, uploaded DESC, photo_id DESC
    LIMIT ${pageSize + 1}
  `)
  const last = result.rows[pageSize - 1]
  return {
    items: result.rows.slice(0, pageSize).map(({ id, activityId, title, thumbnail }) => ({
      id, activityId, title, thumbnail: jpeg(thumbnail),
    })),
    total: cursor ? null : result.rows[0]?.total ?? 0,
    next: result.rows.length > pageSize ? `${last.started}_${last.uploaded}_${last.id}` : null,
  }
}

function ownedPhoto(userId: string, { activityId, id }: PhotoKey) {
  return and(eq(photos.id, id), eq(photos.activityId, activityId),
    exists(db.select({ id: activities.activityId }).from(activities).where(ownedWorkout(userId, activityId))))
}

export async function getActivityPhoto(userId: string, key: PhotoKey) {
  const [photo] = await db.select({ image: photos.image }).from(photos).where(ownedPhoto(userId, key))
  return photo ? { image: jpeg(photo.image) } : null
}

export async function deleteActivityPhoto(userId: string, key: PhotoKey) {
  const [removed] = await db.delete(photos).where(ownedPhoto(userId, key)).returning({ id: photos.id })
  return removed ?? null
}
