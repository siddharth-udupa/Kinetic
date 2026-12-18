import { and, desc, eq, sql } from "drizzle-orm"
import { db } from "../db"
import { plannedRoutes as plans } from "../schema"

const owned = (userId: string, id: string) => and(eq(plans.userId, userId), eq(plans.id, id))

export function listPlans(userId: string, page: number) {
  return db.select({
    id: plans.id, name: plans.name, distance: plans.distance, duration: plans.duration,
    revision: plans.revision, updatedAt: plans.updatedAt,
  }).from(plans).where(eq(plans.userId, userId))
    .orderBy(desc(plans.updatedAt), plans.id).limit(21).offset(page * 20)
}

export async function readPlan(userId: string, id: string) {
  const [row] = await db.select().from(plans).where(owned(userId, id))
  return row
}

export async function writePlan(userId: string, id: string, revision: number,
  data: Pick<typeof plans.$inferInsert, "name" | "snapshot" | "distance" | "duration">) {
  if (revision === 0) {
    const [row] = await db.insert(plans).values({ ...data, id, userId })
      .onConflictDoNothing().returning()
    return row
  }
  const [row] = await db.update(plans)
    .set({ ...data, revision: sql`${plans.revision} + 1`, updatedAt: new Date() })
    .where(and(owned(userId, id), eq(plans.revision, revision))).returning()
  return row
}

export async function deletePlan(userId: string, id: string, revision: number) {
  const [row] = await db.delete(plans).where(and(owned(userId, id), eq(plans.revision, revision)))
    .returning({ id: plans.id })
  return row
}
