import { getActivityPhoto } from "@repo/db"
import { ActivityPhotoQuery } from "@repo/validation"
import { profileRead } from "../request"

export const GET = profileRead(ActivityPhotoQuery, getActivityPhoto)
