import { getGearItem } from "@repo/db"
import { GearId } from "@repo/validation"
import { profileRead } from "../../request"

export const GET = profileRead(GearId, getGearItem)
