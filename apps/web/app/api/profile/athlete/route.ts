import { getSharedAthlete } from "@repo/db"
import { AthleteLookup } from "@repo/validation"
import { profileRead } from "../request"

export const GET = profileRead(AthleteLookup, getSharedAthlete)
