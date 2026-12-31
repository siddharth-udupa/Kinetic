import { relations, sql } from "drizzle-orm"
import { check, customType, date, index, pgTable, primaryKey, text, uuid, timestamp, integer, boolean, real, jsonb, pgEnum, uniqueIndex } from "drizzle-orm/pg-core"


export const ActivityType = pgEnum("activity_type", ["run", "walk", "ride", "hike", "swim"])

export const theme = pgEnum("theme", ["system", "dark", "light"])

export const distanceUnit = pgEnum("distance_unit", ["metric", "imperial"])

export const elevationUnit = pgEnum("elevation_unit", ["meters", "feet"])

export const paceUnit = pgEnum("pace_unit", ["min/km", "min/mi"])

export const speedUnit = pgEnum("speed_unit", ["km/h", "mph", "m/s"])

export const weightUnit = pgEnum("weight_unit", ["kg", "lb"])

export const timeFormat = pgEnum("time_format", ["12h", "24h"])


export const activities = pgTable("activities", {
  activityId: uuid("activity_id").defaultRandom().primaryKey(),
  userId: text("user_id").notNull().references(() => user.id, { onDelete: "cascade" }),
  type: ActivityType("type").notNull(),
  title: text("title").notNull(),
  description: text("description"),
  location: text("location"),
  distance: integer("distance").notNull(),
  duration: integer("duration").notNull(),
  encodedPolyline: text("encoded_polyline"),
  maxSpeedMps: real("max_speed_mps"),
  elevationGain: integer("elevation_gain").notNull(),
  elevationLoss: integer("elevation_loss").notNull(),
  startTime: timestamp("start_time"),
  endTime: timestamp("end_time"),
  createdAt: timestamp("created_at").defaultNow().notNull()
}, table => [index("activities_user_id_idx").on(table.userId)])


// Store as JSON arrays — efficient for bulk reads, no joins needed
export const activityStreams = pgTable("activity_streams", {
  id: uuid("id").defaultRandom().primaryKey(),
  activityId: uuid("activity_id").notNull().references(() => activities.activityId, { onDelete: "cascade" }),
  timeData: jsonb("time_data").notNull().$type<number[]>(),
  distanceData: jsonb("distance_data").notNull().$type<number[]>(),
  altitudeData: jsonb("altitude_data").notNull().$type<number[]>(),
  speedData: jsonb("speed_data").notNull().$type<number[]>(),
  createdAt: timestamp("created_at").defaultNow().notNull(),
})


// One fastest continuous section per distance and activity. The positions are
// metres along the recorded track, independent of display polyline vertices.
export const activityEfforts = pgTable("activity_efforts", {
  activityId: uuid("activity_id").notNull().references(() => activities.activityId, { onDelete: "cascade" }),
  distance: integer("distance").notNull(),
  startDistance: integer("start_distance").notNull(),
  duration: integer("duration").notNull(),
}, table => [primaryKey({ columns: [table.activityId, table.distance] })])

export type ActivityEffortInput = Omit<typeof activityEfforts.$inferInsert, "activityId">

// One continuous run of timed GPS fixes. Distance is from the start of the
// workout, time is relative to this section. Coordinates use polyline precision.
export type TimedSection = [metres: number, seconds: number, latE5: number, lngE5: number][]
export type SegmentPath = [latE5: number, lngE5: number][]

export const activityTracks = pgTable("activity_tracks", {
  activityId: uuid("activity_id").primaryKey().references(() => activities.activityId, { onDelete: "cascade" }),
  south: integer("south").notNull(),
  north: integer("north").notNull(),
  west: integer("west").notNull(),
  east: integer("east").notNull(),
  sections: jsonb("sections").notNull().$type<TimedSection[]>(),
})

// A segment inherits its sport, owner and lifetime from its source workout.
export const personalSegments = pgTable("personal_segments", {
  id: uuid("segment_id").defaultRandom().primaryKey(),
  sourceId: uuid("source_id").notNull().references(() => activityTracks.activityId, { onDelete: "cascade" }),
  name: text("name").notNull(),
  startDistance: integer("start_distance").notNull(),
  distance: integer("distance").notNull(),
  path: jsonb("path").notNull().$type<SegmentPath>(),
  created: timestamp("created", { withTimezone: true }).notNull().defaultNow(),
}, table => [
  uniqueIndex("personal_segments_range_idx").on(table.sourceId, table.startDistance, table.distance),
  check("segment_range", sql`${table.startDistance} >= 0 AND ${table.distance} BETWEEN 200 AND 10000`),
])

export const segmentAttempts = pgTable("segment_attempts", {
  segmentId: uuid("segment_id").notNull().references(() => personalSegments.id, { onDelete: "cascade" }),
  activityId: uuid("activity_id").notNull().references(() => activityTracks.activityId, { onDelete: "cascade" }),
  startDistance: integer("start_distance").notNull(),
  endDistance: integer("end_distance").notNull(),
  duration: integer("duration").notNull(),
}, table => [
  primaryKey({ columns: [table.segmentId, table.activityId] }),
  index("segment_attempts_activity_idx").on(table.activityId),
  check("attempt_range", sql`${table.startDistance} >= 0 AND ${table.endDistance} > ${table.startDistance} AND ${table.duration} > 0`),
])

export type SegmentMatch = Omit<typeof segmentAttempts.$inferInsert, "activityId" | "segmentId">

export const athleteGear = pgTable("athlete_gear", {
  id: uuid("gear_id").primaryKey(),
  userId: text("user_id").notNull().references(() => user.id, { onDelete: "cascade" }),
  name: text("name").notNull(),
  kind: text("kind").notNull().$type<"shoes" | "bike" | "other">(),
  retired: boolean("retired").notNull().default(false),
  revision: integer("revision").notNull().default(1),
  created: timestamp("created", { withTimezone: true }).notNull().defaultNow(),
}, table => [
  index("athlete_gear_library_idx").on(table.userId, table.retired, table.created, table.id),
  check("gear_kind", sql`${table.kind} IN ('shoes', 'bike', 'other')`),
])

// One optional item per workout. The links are the mileage ledger, so a
// reassignment or deletion never needs to update a second distance counter.
export const activityGear = pgTable("activity_gear", {
  activityId: uuid("activity_id").primaryKey().references(() => activities.activityId, { onDelete: "cascade" }),
  gearId: uuid("gear_id").notNull().references(() => athleteGear.id, { onDelete: "cascade" }),
}, table => [index("activity_gear_gear_idx").on(table.gearId)])

export const activityRatings = pgTable("activity_ratings", {
  activityId: uuid("activity_id").primaryKey().references(() => activities.activityId, { onDelete: "cascade" }),
  rating: integer("rating").notNull(),
}, table => [check("rating_range", sql`${table.rating} BETWEEN 1 AND 10`)])

// Store only re-encoded JPEGs. Ownership and lifetime come from the workout.
const bytea = customType<{ data: Buffer, driverData: Buffer }>({ dataType: () => "bytea" })
export const activityPhotos = pgTable("activity_photos", {
  id: uuid("photo_id").defaultRandom().primaryKey(),
  activityId: uuid("activity_id").notNull().references(() => activities.activityId, { onDelete: "cascade" }),
  uploaded: timestamp("uploaded", { withTimezone: true }).notNull().defaultNow(),
  digest: text("digest").notNull(),
  thumbnail: bytea("thumbnail").notNull(),
  image: bytea("image").notNull(),
}, table => [uniqueIndex("activity_photos_content_idx").on(table.activityId, table.digest)])

// A new Monday supersedes the previous target for this sport. A zero target
// ends the recurrence without erasing prior weeks.
export const weeklyGoals = pgTable("weekly_goals", {
  userId: text("user_id").notNull().references(() => user.id, { onDelete: "cascade" }),
  sport: text("sport").notNull().$type<typeof activities.$inferSelect.type | "all">(),
  week: date("effective_week").notNull(),
  metric: text("metric").notNull().$type<"distance" | "duration" | "count">(),
  target: integer("target").notNull(),
}, table => [
  primaryKey({ columns: [table.userId, table.sport, table.week] }),
  check("weekly_goal_target", sql`${table.target} >= 0`),
])

export type WeeklyGoal = Omit<typeof weeklyGoals.$inferSelect, "userId">

export const userPreferences = pgTable("user_preferences", {
  userId: text("user_id").primaryKey().references(() => user.id, { onDelete: "cascade" }),
  onBoarded: boolean("on_boarded").default(false),
  theme: theme("theme").default("system").notNull(),
  distanceUnit: distanceUnit("distance_unit").default("metric").notNull(),
  elevationUnit: elevationUnit("elevation_unit").default("meters").notNull(),
  paceUnit: paceUnit("pace_unit").default("min/km").notNull(),
  speedUnit: speedUnit("speed_unit").default("km/h").notNull(),
  weightUnit: weightUnit("weight_unit").default("kg").notNull(),
  timeFormat: timeFormat("time_format").default("24h").notNull(),
  updatedAt: timestamp("updated_at").defaultNow().$onUpdate(() => new Date()),
})

export type activitiesType = typeof activities.$inferSelect
export type activitiesInsertType = typeof activities.$inferInsert

export type activityStreamsType = typeof activityStreams.$inferSelect
export type activityStreamsInsertType = typeof activityStreams.$inferInsert


export type preferencesType = typeof userPreferences.$inferSelect
export type preferencesInsertType = typeof userPreferences.$inferInsert


export const user = pgTable("user", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  username: text("username").unique(),
  email: text("email").notNull().unique(),
  emailVerified: boolean("email_verified").notNull(),
  image: text("image"),
  createdAt: timestamp("created_at").notNull(),
  updatedAt: timestamp("updated_at").notNull(),
})

// Athlete display fields stay out of Better Auth's compact session cookie.
// An account photo can be hidden even when there is no uploaded replacement.
export const athleteProfiles = pgTable("athlete_profiles", {
  userId: text("user_id").primaryKey().references(() => user.id, { onDelete: "cascade" }),
  name: text("name").notNull(),
  bio: text("bio").notNull().default(""),
  avatar: text("avatar"),
  hideAccountPhoto: boolean("hide_account_photo").notNull().default(false),
  revision: integer("revision").notNull().default(1),
  shareId: uuid("share_id").unique(),
})

// Connections survive switching off sharing. Other athletes can only see
// profiles that currently have a share ID.
export const athleteFollows = pgTable("athlete_follows", {
  followerId: text("follower_id").notNull().references(() => athleteProfiles.userId, { onDelete: "cascade" }),
  targetId: text("target_id").notNull().references(() => athleteProfiles.userId, { onDelete: "cascade" }),
}, table => [
  primaryKey({ columns: [table.followerId, table.targetId] }),
  index("athlete_follows_target_idx").on(table.targetId, table.followerId),
  check("different_athletes", sql`${table.followerId} <> ${table.targetId}`),
])

export const session = pgTable("session", {
  id: text("id").primaryKey(),
  expiresAt: timestamp("expires_at").notNull(),
  token: text("token").notNull().unique(),
  createdAt: timestamp("created_at").notNull(),
  updatedAt: timestamp("updated_at").notNull(),
  ipAddress: text("ip_address"),
  userAgent: text("user_agent"),
  userId: text("user_id").notNull().references(() => user.id, { onDelete: "cascade" }),
})

export const account = pgTable("account", {
  id: text("id").primaryKey(),
  accountId: text("account_id").notNull(),
  providerId: text("provider_id").notNull(),
  userId: text("user_id").notNull().references(() => user.id, { onDelete: "cascade" }),
  accessToken: text("access_token"),
  refreshToken: text("refresh_token"),
  idToken: text("id_token"),
  accessTokenExpiresAt: timestamp("access_token_expires_at"),
  refreshTokenExpiresAt: timestamp("refresh_token_expires_at"),
  scope: text("scope"),
  password: text("password"),   // Hashed password lives here, not on the user table.
  createdAt: timestamp("created_at").notNull(),
  updatedAt: timestamp("updated_at").notNull(),
})

export const verification = pgTable("verification", {
  id: text("id").primaryKey(),
  identifier: text("identifier").notNull(),
  value: text("value").notNull(),
  expiresAt: timestamp("expires_at").notNull(),
  createdAt: timestamp("created_at"),
  updatedAt: timestamp("updated_at"),
})


export const activitiesRelations = relations(activities, ({ one, many }) => ({
  streams: many(activityStreams),

  user: one(user, {
    fields: [activities.userId],
    references: [user.id],
  }),
}))

export const activityStreamsRelations = relations(activityStreams, ({ one }) => ({
  activity: one(activities, {
    fields: [activityStreams.activityId],
    references: [activities.activityId],
  }),
}))

export const userPreferencesRelations = relations(userPreferences, ({ one }) => ({
  user: one(user, {
    fields: [userPreferences.userId],
    references: [user.id],
  }),
}))

export const userRelations = relations(user, ({ many, one }) => ({
  activities: many(activities),
  preferences: one(userPreferences, {
    fields: [user.id],
    references: [userPreferences.userId],
  }),
}))

export const plannedRoutes = pgTable("planned_routes", {
  id: uuid("id").primaryKey(),
  userId: text("user_id").notNull().references(() => user.id, { onDelete: "cascade" }),
  name: text("name").notNull(),
  distance: integer("distance").notNull(),
  duration: integer("duration").notNull(),
  snapshot: jsonb("snapshot").notNull(),
  revision: integer("revision").notNull().default(1),
  updatedAt: timestamp("updated_at").notNull().defaultNow(),
}, table => [index("planned_routes_owner_idx").on(table.userId, table.updatedAt)])
