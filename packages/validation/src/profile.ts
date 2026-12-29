import { z } from "zod"
import { ActivityTypeSchema } from "./zodSchema"

export const TimeZoneSchema = z.string().max(100).refine(zone => {
  // PostgreSQL interprets bare signed offsets differently from Intl.
  if (/^[+-]/.test(zone)) return false
  try {
    new Intl.DateTimeFormat("en", { timeZone: zone })
    return true
  } catch (error) {
    if (!(error instanceof RangeError)) throw error
    return false
  }
}, "Invalid time zone").default("UTC")

const date = z.iso.date().refine(value => !value.startsWith("0000"))
const monday = date.refine(value => new Date(value).getUTCDay() === 1, "Expected a Monday")
const cursor = z.string().max(80)
  .transform(value => value.split("_"))
  .pipe(z.tuple([z.iso.datetime({ precision: 6 }).refine(value => !value.startsWith("0000")), z.uuid()]))
  .transform(([started, id]) => ({ started, id }))

export const ProgressQuery = z.strictObject({ timeZone: TimeZoneSchema })
export const RecordsQuery = ProgressQuery.extend({ activityId: z.uuid().optional() })
export const HistoryQuery = ProgressQuery.extend({
  sport: ActivityTypeSchema.optional(),
  day: date.optional(),
  week: monday.optional(),
  q: z.string().trim().max(100).regex(/^[^\0]*$/).optional(),
  cursor: cursor.optional(),
}).refine(filter => !(filter.day && filter.week), "Choose a day or a week")

export const ProfileActivityQuery = z.strictObject({ activityId: z.uuid() })
export const RatingInput = ProfileActivityQuery.extend({ rating: z.int().min(1).max(10).nullable() })
export const GoalInput = ProgressQuery.extend({
  sport: z.union([z.literal("all"), ActivityTypeSchema]),
  week: monday,
  metric: z.enum(["distance", "duration", "count"]),
  target: z.int().nonnegative(),
}).refine(({ metric, target }) =>
  metric === "distance" ? target <= 10_000_000 :
    metric === "duration" ? target <= 604800 && target % 60 === 0 : target <= 1000)
