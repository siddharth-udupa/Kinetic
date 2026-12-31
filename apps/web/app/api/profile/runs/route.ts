import { getRecentRuns } from "@repo/db"
import { ProgressQuery } from "@repo/validation"
import { profileRead } from "../request"

export const GET = profileRead(ProgressQuery, (owner, query) => getRecentRuns(owner, query.timeZone))
