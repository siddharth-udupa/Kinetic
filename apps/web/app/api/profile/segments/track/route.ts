import { getSegmentTrack } from "@repo/db"
import { SegmentTrackQuery } from "@repo/validation"
import { profileRead } from "../../request"

export const GET = profileRead(SegmentTrackQuery, getSegmentTrack)
