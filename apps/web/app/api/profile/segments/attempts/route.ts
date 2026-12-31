import { getSegmentAttempts } from "@repo/db"
import { SegmentAttemptsQuery } from "@repo/validation"
import { profileRead } from "../../request"

export const GET = profileRead(SegmentAttemptsQuery, getSegmentAttempts)
