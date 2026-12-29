import { getProfileStatistics } from "@repo/db"
import { StatisticsQuery } from "@repo/validation"
import { profileRead } from "../request"

export const GET = profileRead(StatisticsQuery, getProfileStatistics)
