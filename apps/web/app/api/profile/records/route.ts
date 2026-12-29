import { getPersonalRecords } from "@repo/db"
import { RecordsQuery } from "@repo/validation"
import { profileRead } from "../request"

export const GET = profileRead(RecordsQuery, (owner, query) => getPersonalRecords(owner, query))
