import { getProfileActivities } from "@repo/db"
import { HistoryQuery } from "@repo/validation"
import { profileRead } from "../request"

export const GET = profileRead(HistoryQuery, getProfileActivities)
