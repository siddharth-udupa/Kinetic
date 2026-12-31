import { assignGear, getGearAssignment } from "@repo/db"
import { GearAssignment, ProfileActivityQuery } from "@repo/validation"
import { profileRead, profileWrite } from "../../request"
import { gearResult } from "../result"

export const GET = profileRead(ProfileActivityQuery, getGearAssignment)
export const PUT = profileWrite(GearAssignment, async (owner, input) => gearResult(await assignGear(owner, input)))
