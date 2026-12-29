import { and, eq, sql } from "drizzle-orm"
import { db } from "../db"
import { activities, activityGear as links, athleteGear as gear } from "../schema"
import { workoutTime } from "./workoutTime"

type Gear = Pick<typeof gear.$inferSelect, "id" | "name" | "kind" | "revision" | "retired">
type GearPage = { retired: boolean, cursor?: { started: string, id: string } }
type GearRow = Gear & { created: string, distance: number, count: number, total: number | null }
type Assignment = { activityId: string, previousId: string | null }
type Transaction = Parameters<Parameters<typeof db.transaction>[0]>[0]

const pageSize = 12
const owned = (userId: string, id: string) => and(eq(gear.userId, userId), eq(gear.id, id))

// Use exactly the same linked, non-future workouts for More and the library.
// Only load aggregates for the requested owner and list page.
function usage(userId: string, instant: string) {
  return sql`SELECT count(*)::int AS count, coalesce(sum(distance), 0)::float8 AS distance,
      max(${workoutTime}) AS last_used
    FROM ${links} l JOIN ${activities} USING (activity_id)
    WHERE l.gear_id = g.gear_id AND user_id = ${userId} AND ${workoutTime} <= ${instant}::timestamptz`
}

export function recentGear(userId: string, instant: string) {
  return sql`(SELECT json_build_object('name', g.name, 'kind', g.kind, 'retired', g.retired, 'distance', distance)
    FROM ${gear} g CROSS JOIN LATERAL (${usage(userId, instant)}) totals
    WHERE g.user_id = ${userId}
    ORDER BY g.retired, last_used DESC NULLS LAST, g.created DESC, g.gear_id DESC LIMIT 1)`
}

export async function getGear(userId: string, { retired, cursor }: GearPage) {
  const result = await db.execute<GearRow>(sql`
    WITH page AS (
      SELECT gear_id, name, kind, revision, retired, created,
        ${cursor ? sql`NULL` : sql`(count(*) OVER ())::int`} AS total
      FROM ${gear} WHERE user_id = ${userId} AND retired = ${retired}
        ${cursor ? sql`AND (created, gear_id) < (${cursor.started}::timestamptz, ${cursor.id}::uuid)` : sql.empty()}
      ORDER BY created DESC, gear_id DESC LIMIT ${pageSize + 1}
    )
    SELECT g.gear_id AS id, name, kind, revision, retired, count, distance, total,
      to_char(g.created AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"') AS created
    FROM page g CROSS JOIN LATERAL (${usage(userId, new Date().toISOString())}) totals
    ORDER BY g.created DESC, g.gear_id DESC
  `)
  const last = result.rows[pageSize - 1]
  return {
    total: cursor ? null : result.rows[0]?.total ?? 0,
    items: result.rows.slice(0, pageSize).map(({ total: _total, created: _created, ...item }) => item),
    next: result.rows.length > pageSize ? `${last.created}_${last.id}` : null,
  }
}

export async function getGearItem(userId: string, { id }: { id: string }) {
  const result = await db.execute<Gear & { count: number, distance: number }>(sql`
    SELECT g.gear_id AS id, name, kind, revision, retired, count, distance
    FROM ${gear} g CROSS JOIN LATERAL (${usage(userId, new Date().toISOString())}) totals
    WHERE g.gear_id = ${id}::uuid AND g.user_id = ${userId}
  `)
  return result.rows[0] ?? null
}

export const assignedGear = sql<Gear | null>`(
  SELECT json_build_object('id', g.gear_id, 'name', g.name, 'kind', g.kind,
    'revision', g.revision, 'retired', g.retired)
  FROM ${links} l JOIN ${gear} g USING (gear_id)
  WHERE l.activity_id = ${activities.activityId} AND g.user_id = ${activities.userId}
)`

export async function getGearAssignment(userId: string, { activityId }: { activityId: string }) {
  const [row] = await db.select({ gear: assignedGear }).from(activities)
    .where(and(eq(activities.userId, userId), eq(activities.activityId, activityId)))
  return row ?? null
}

// Lock the workout before checking the previous selection. Two screens
// cannot silently replace one another's pair of shoes.
async function lockSelection(tx: Transaction, userId: string, { activityId, previousId }: Assignment, next: string | null) {
  const [workout] = await tx.select({ id: activities.activityId }).from(activities)
    .where(and(eq(activities.userId, userId), eq(activities.activityId, activityId), sql`${workoutTime} <= now()`))
    .for("update")
  if (!workout) return "missing"
  const [link] = await tx.select({ id: links.gearId }).from(links).where(eq(links.activityId, activityId)).for("update")
  const current = link?.id ?? null
  if (current === next) return "same"
  return current === previousId ? "change" : "stale"
}

async function linkGear(tx: Transaction, activityId: string, gearId: string) {
  await tx.insert(links).values({ activityId, gearId })
    .onConflictDoUpdate({ target: links.activityId, set: { gearId } })
}

export async function assignGear(userId: string, input: Assignment & { gearId: string | null }) {
  const { activityId, gearId } = input
  return db.transaction(async tx => {
    const state = await lockSelection(tx, userId, input, gearId)
    if (state === "missing") return null
    if (state === "stale") return "stale"
    if (state === "same") return { gearId }
    if (gearId === null) {
      await tx.delete(links).where(eq(links.activityId, activityId))
    } else {
      const [item] = await tx.select({ retired: gear.retired }).from(gear).where(owned(userId, gearId)).for("share")
      if (!item) return null
      if (item.retired) return "retired"
      await linkGear(tx, activityId, gearId)
    }
    return { gearId }
  })
}

type NewGear = Pick<Gear, "id" | "kind" | "name"> & { assignment?: Assignment }

export async function addGear(userId: string, { id, kind, name, assignment }: NewGear) {
  return db.transaction(async tx => {
    const state = assignment ? await lockSelection(tx, userId, assignment, id) : undefined
    if (state === "missing") return null
    if (state === "stale") return "stale"
    const [added] = await tx.insert(gear).values({ id, userId, kind, name })
      .onConflictDoNothing().returning({ id: gear.id })
    if (!added) {
      const [prior] = await tx.select({ name: gear.name, kind: gear.kind, revision: gear.revision })
        .from(gear).where(owned(userId, id))
      if (!prior) return null
      if (prior.revision !== 1 || prior.name !== name || prior.kind !== kind || state === "change") return "stale"
      return { id }
    }
    if (assignment) await linkGear(tx, assignment.activityId, id)
    return added
  })
}

export async function updateGear(userId: string, { id, name, kind, retired, revision }: Gear) {
  const [row] = await db.update(gear).set({ name, kind, retired, revision: revision + 1 })
    .where(and(owned(userId, id), eq(gear.revision, revision))).returning({ id: gear.id })
  return row ?? "stale"
}

export async function deleteGear(userId: string, { id, revision }: Pick<Gear, "id" | "revision">) {
  const [removed] = await db.delete(gear).where(and(owned(userId, id), eq(gear.revision, revision)))
    .returning({ id: gear.id })
  return removed ?? "stale"
}
