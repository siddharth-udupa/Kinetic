import { getProfileHeader } from "@repo/db"
import { z } from "@repo/validation"
import { profileRead } from "./request"

export const GET = profileRead(z.strictObject({}), owner => getProfileHeader(owner))
