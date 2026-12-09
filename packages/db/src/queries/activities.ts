import { and, desc, eq } from "drizzle-orm"
import { db } from "../db"
import {
  activities,
  type activitiesInsertType,
  activityStreams,
  type activityStreamsInsertType,
  user,
} from "../schema"

export type ActivityDetailsType = NonNullable<Awaited<ReturnType<typeof getActivityDetails>>>

export async function getActivitiesByUser(userId: string, limit = 5, offset = 0) {
  const UserActivities = await db
    .select({
      userName: user.name,
      activityId: activities.activityId,
      userId: activities.userId,
      type: activities.type,
      title: activities.title,
      description: activities.description,
      location: activities.location,
      distance: activities.distance,
      duration: activities.duration,
      encodedPolyline: activities.encodedPolyline,
      maxSpeedMps: activities.maxSpeedMps,
      elevationGain: activities.elevationGain,
      elevationLoss: activities.elevationLoss,
      startTime: activities.startTime,
      endTime: activities.endTime,
      createdAt: activities.createdAt,
    })
    .from(user)
    .innerJoin(activities, eq(activities.userId, user.id))
    .where(eq(activities.userId, userId))
    .limit(limit)
    .offset(offset)
    .orderBy(desc(activities.createdAt), desc(activities.activityId))

  return UserActivities
}

export async function getActivityDetails(activityId: string, userId: string) {
  const activity = await db.query.activities.findFirst({
    where: and(
      eq(activities.activityId, activityId),
      eq(activities.userId, userId)
    ),
    with: {
      streams: true,
      user: {
        with: {
          preferences: true,
        },
      },
    },
  })

  return activity
}

export type ActivityStreamsInput = Omit<
  activityStreamsInsertType,
  "id" | "activityId" | "createdAt"
>

/**
 * Inserts an activity and its streams atomically: a failed streams insert rolls back
 * the activity instead of leaving it with no track data.
 */
export async function CreateActivity(
  data: activitiesInsertType,
  streams?: ActivityStreamsInput
) {
  return db.transaction(async (tx) => {
    const insert = tx.insert(activities).values(data)
    const [activity] = data.activityId
      ? await insert.onConflictDoNothing({ target: activities.activityId }).returning()
      : await insert.returning()

    if (!activity) {
      // A retry can arrive after the original transaction committed.
      if (!data.activityId) throw new Error("Activity insert returned no row.")
      const [existing] = await tx.select().from(activities).where(and(
        eq(activities.activityId, data.activityId),
        eq(activities.userId, data.userId),
      ))
      if (!existing) throw new Error("Could not resolve recorded activity after a conflict.")
      return existing
    }

    if (streams) {
      await tx.insert(activityStreams).values({
        activityId: activity.activityId,
        timeData: streams.timeData,
        distanceData: streams.distanceData,
        altitudeData: streams.altitudeData,
        speedData: streams.speedData,
      })
    }

    return activity
  })
}

export async function DeleteActivity(activityId: string, userId?: string) {
  const whereClause = userId
    ? and(eq(activities.activityId, activityId), eq(activities.userId, userId))
    : eq(activities.activityId, activityId)

  const [res] = await db
    .delete(activities)
    .where(whereClause)
    .returning({ id: activities.activityId })

  return res ?? null
}