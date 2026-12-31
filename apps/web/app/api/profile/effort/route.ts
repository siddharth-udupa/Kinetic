import { getRating, saveRating } from "@repo/db"
import { ProfileActivityQuery, RatingInput } from "@repo/validation"
import { profileRead, profileWrite } from "../request"

export const GET = profileRead(ProfileActivityQuery, (owner, input) => getRating(owner, input.activityId))
export const PUT = profileWrite(RatingInput, (owner, input) => saveRating(owner, input.activityId, input.rating))
