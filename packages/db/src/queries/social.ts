import { randomUUID } from "node:crypto"
import { and, eq, gt, isNotNull, or, sql } from "drizzle-orm"
import { db } from "../db"
import { athleteFollows as follows, athleteProfiles as profiles, user } from "../schema"

type Sharing =
  | { enabled: true, revision: number, name: string, username: string | null }
  | { enabled: false, shareId: string }

export async function setProfileSharing(owner: string, input: Sharing) {
  return db.transaction(async tx => {
    // Same lock order as editProfile, including a first-time share. Never
    // publish a profile that changed since the athlete saw the preview.
    const [account] = await tx.select({ name: user.name, username: user.username }).from(user)
      .where(eq(user.id, owner)).for("update")
    if (!account) return null
    const [current] = await tx.select({ name: profiles.name, revision: profiles.revision, shareId: profiles.shareId })
      .from(profiles).where(eq(profiles.userId, owner))
    if (!input.enabled) {
      if (current?.shareId !== input.shareId) return "stale"
    } else if (current?.shareId || (current?.revision ?? 0) !== input.revision ||
      (current?.name ?? account.name).trim() !== input.name || account.username !== input.username) {
      return "stale"
    }
    const change = { shareId: input.enabled ? randomUUID() : null, revision: (current?.revision ?? 0) + 1 }
    if (current) {
      await tx.update(profiles).set(change).where(eq(profiles.userId, owner))
    } else {
      await tx.insert(profiles).values({ userId: owner, name: account.name.trim(), ...change })
    }
    return change
  })
}

// Both reads require a live share ID. No account photo, login identifier,
// workout data or aggregates belong in this projection.
const sharedBadge = {
  id: sql<string>`${profiles.shareId}`,
  name: profiles.name,
  username: user.username,
  image: profiles.avatar,
}

export async function getSharedAthlete(viewer: string, lookup: { id: string } | { username: string }) {
  const [athlete] = await db.select({
    ...sharedBadge,
    bio: profiles.bio,
    isSelf: sql<boolean>`${profiles.userId} = ${viewer}`,
    following: sql<boolean>`EXISTS (SELECT 1 FROM ${follows} WHERE
      ${follows.followerId} = ${viewer} AND ${follows.targetId} = ${profiles.userId})`,
    followsYou: sql<boolean>`EXISTS (SELECT 1 FROM ${follows} WHERE
      ${follows.targetId} = ${viewer} AND ${follows.followerId} = ${profiles.userId})`,
  }).from(profiles).innerJoin(user, eq(user.id, profiles.userId)).where(and(
    isNotNull(profiles.shareId),
    "id" in lookup ? eq(profiles.shareId, lookup.id) : eq(user.username, lookup.username),
  ))
  return athlete ?? null
}

const pageSize = 12

export async function getFollows(owner: string, { list, cursor }: { list: "followers" | "following", cursor?: string }) {
  const incoming = list === "followers"
  const rows = await db.select({
    ...sharedBadge,
    total: cursor ? sql<null>`NULL` : sql<number>`(count(*) OVER ())::int`,
  }).from(follows)
    .innerJoin(profiles, eq(profiles.userId, incoming ? follows.followerId : follows.targetId))
    .innerJoin(user, eq(user.id, profiles.userId))
    .where(and(
      eq(incoming ? follows.targetId : follows.followerId, owner),
      isNotNull(profiles.shareId),
      cursor ? gt(profiles.shareId, cursor) : undefined,
    )).orderBy(profiles.shareId).limit(pageSize + 1)
  return {
    total: cursor ? null : rows[0]?.total ?? 0,
    next: rows.length > pageSize ? rows[pageSize - 1].id : null,
    items: rows.slice(0, pageSize).map(({ total: _total, ...item }) => item),
  }
}

export async function changeFollow(owner: string, { id, action }: { id: string, action: "follow" | "unfollow" | "remove" }) {
  return db.transaction(async tx => {
    // Hold both visibility decisions through the write, in a stable order
    // even when two athletes follow each other at the same time.
    const pair = await tx.select({ userId: profiles.userId, shareId: profiles.shareId }).from(profiles)
      .where(or(eq(profiles.userId, owner), eq(profiles.shareId, id)))
      .orderBy(profiles.userId).for("share")
    const other = pair.find(row => row.shareId === id)
    if (!other) return null
    if (other.userId === owner) return "self"
    const followerId = action === "remove" ? other.userId : owner
    const targetId = action === "remove" ? owner : other.userId
    if (action === "follow") {
      if (!pair.find(row => row.userId === owner)?.shareId) return "private"
      await tx.insert(follows).values({ followerId, targetId }).onConflictDoNothing()
    } else {
      await tx.delete(follows).where(and(eq(follows.followerId, followerId), eq(follows.targetId, targetId)))
    }
    return { action }
  })
}
