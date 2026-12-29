import { sql } from "drizzle-orm"
import { activities } from "../schema"

// Drizzle stores start_time as UTC without an offset. Legacy undated activities
// use the database-local default now() on created_at. Always compare instants.
export const workoutTime = sql`coalesce(
  ${activities.startTime} AT TIME ZONE 'UTC', ${activities.createdAt}::timestamptz
)`
