import { getProgress } from "@repo/db"
import { ProgressQuery } from "@repo/validation"
import { profileRead } from "../request"

export const GET = profileRead(ProgressQuery, (owner, query) => getProgress(owner, query.timeZone))
