import { addGear, deleteGear, getGear, updateGear } from "@repo/db"
import { GearEdit, GearQuery, GearVersion, NewGear } from "@repo/validation"
import { profileRead, profileWrite } from "../request"
import { gearResult } from "./result"

export const GET = profileRead(GearQuery, getGear)
export const POST = profileWrite(NewGear, async (owner, input) => gearResult(await addGear(owner, input)))
export const PUT = profileWrite(GearEdit, async (owner, input) => gearResult(await updateGear(owner, input)))
export const DELETE = profileWrite(GearVersion, async (owner, input) => gearResult(await deleteGear(owner, input)))
