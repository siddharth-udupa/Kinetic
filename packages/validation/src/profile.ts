import { z } from "zod"
import { MAX_SEGMENT_METRES, MIN_SEGMENT_METRES } from "@repo/types"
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
const instant = z.iso.datetime({ precision: 6 }).refine(value => !value.startsWith("0000"))
const cursor = z.string().max(80)
  .transform(value => value.split("_"))
  .pipe(z.tuple([instant, z.uuid()]))
  .transform(([started, id]) => ({ started, id }))

export const ProgressQuery = z.strictObject({ timeZone: TimeZoneSchema })
export const MAX_PHOTO_BYTES = 8 * 1024 * 1024
export const PHOTO_BODY_LIMIT = Math.ceil(MAX_PHOTO_BYTES / 3) * 4 + 8192
export const PhotoInput = z.string().min(4).max(PHOTO_BODY_LIMIT - 8192)
export const AthleteUsername = z.string().trim().toLowerCase().regex(/^[a-z0-9_]{3,20}$/)
const DisplayName = z.string().trim().min(1).max(60).regex(/^[^\p{Cc}\p{Cs}]+$/u)
export const AthleteEdit = z.strictObject({
  name: DisplayName,
  bio: z.string().trim().max(160).refine(text => !/[\p{Cc}\p{Cs}]/u.test(text.replaceAll("\n", ""))),
  username: AthleteUsername.nullable(),
  previousUsername: z.string().max(100).nullable(),
  revision: z.int().nonnegative(),
  avatar: PhotoInput.nullable().optional(),
}).refine(edit => !edit.previousUsername || !!edit.username)

export const ShareId = z.uuidv4().toLowerCase()
export const ProfileSharing = z.discriminatedUnion("enabled", [
  z.strictObject({
    enabled: z.literal(true), revision: z.int().nonnegative(), name: DisplayName, username: AthleteUsername.nullable(),
  }),
  z.strictObject({ enabled: z.literal(false), shareId: ShareId }),
])
export const AthleteLookup = z.union([
  z.strictObject({ id: ShareId }), z.strictObject({ username: AthleteUsername }),
])
export const FollowsQuery = z.strictObject({
  list: z.enum(["followers", "following"]), cursor: ShareId.optional(),
})
export const FollowInput = z.strictObject({ id: ShareId, action: z.enum(["follow", "unfollow", "remove"]) })

export const RecordsQuery = ProgressQuery.extend({ activityId: z.uuid().optional() })
const calendarYear = z.string().regex(/^(?!0000)\d{4}$/)
export const StatisticsQuery = ProgressQuery.extend({ year: calendarYear.optional() })
export const HistoryQuery = ProgressQuery.extend({
  sport: ActivityTypeSchema.optional(),
  day: date.optional(),
  week: monday.optional(),
  month: z.string().regex(/^(?!0000)\d{4}-(0[1-9]|1[0-2])$/).optional(),
  segmentReady: z.literal("1").optional(),
  gearId: z.union([z.literal("none"), z.uuidv4()]).optional(),
  q: z.string().trim().max(100).regex(/^[^\0]*$/).optional(),
  cursor: cursor.optional(),
}).refine(({ day, week, month }) => [day, week, month].filter(Boolean).length <= 1, "Choose one date range")

export const ProfileActivityQuery = z.strictObject({ activityId: z.uuid() })
export const GearId = z.strictObject({ id: z.uuidv4().toLowerCase() })
export const GearQuery = z.strictObject({
  retired: z.enum(["0", "1"]).optional().transform(value => value === "1"),
  cursor: cursor.optional(),
})
const GearFields = GearId.extend({
  name: DisplayName,
  kind: z.enum(["shoes", "bike", "other"]),
})
const PreviousGear = ProfileActivityQuery.extend({ previousId: z.uuidv4().toLowerCase().nullable() })
export const GearAssignment = PreviousGear.extend({ gearId: z.uuidv4().toLowerCase().nullable() })
export const NewGear = GearFields.extend({ assignment: PreviousGear.optional() })
export const GearVersion = GearId.extend({ revision: z.int().positive().max(2147483646) })
export const GearEdit = GearFields.extend({ revision: GearVersion.shape.revision, retired: z.boolean() })
export const SegmentId = z.strictObject({ id: z.uuid() })
export const SegmentsQuery = z.strictObject({ activityId: z.uuid().optional(), cursor: cursor.optional() })
export const SegmentTrackQuery = ProfileActivityQuery.extend({
  part: z.string().regex(/^\d{1,5}$/).transform(Number).default(0),
})
export const SegmentSelection = ProfileActivityQuery.extend({
  name: DisplayName,
  startDistance: z.int().nonnegative().max(2147483647),
  endDistance: z.int().positive().max(2147483647),
}).refine(({ startDistance, endDistance }) =>
  endDistance - startDistance >= MIN_SEGMENT_METRES && endDistance - startDistance <= MAX_SEGMENT_METRES)
export const SegmentAttemptsQuery = SegmentId.extend({
  timeZone: TimeZoneSchema,
  cursor: z.string().max(48).transform(value => value.split("_"))
    .pipe(z.tuple([z.string().regex(/^[1-9]\d{0,9}$/).transform(Number).pipe(z.int().max(2147483647)), z.uuid()]))
    .transform(([duration, id]) => ({ duration, id })).optional(),
})
export const GalleryQuery = z.strictObject({
  activityId: z.uuid().optional(),
  cursor: z.string().max(100).transform(value => value.split("_"))
    .pipe(z.tuple([instant, instant, z.uuid()]))
    .transform(([started, uploaded, id]) => ({ started, uploaded, id })).optional(),
})
export const ActivityPhotoUpload = ProfileActivityQuery.extend({ photo: PhotoInput })
export const ActivityPhotoQuery = ProfileActivityQuery.extend({ id: z.uuid() })
export const RatingInput = ProfileActivityQuery.extend({ rating: z.int().min(1).max(10).nullable() })
export const GoalInput = ProgressQuery.extend({
  sport: z.union([z.literal("all"), ActivityTypeSchema]),
  week: monday,
  metric: z.enum(["distance", "duration", "count"]),
  target: z.int().nonnegative(),
}).refine(({ metric, target }) =>
  metric === "distance" ? target <= 10_000_000 :
    metric === "duration" ? target <= 604800 && target % 60 === 0 : target <= 1000)
