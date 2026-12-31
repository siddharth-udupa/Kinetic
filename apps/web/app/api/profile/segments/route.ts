import { createSegment, deleteSegment, getSegments } from "@repo/db"
import { defineSegment, matchSegment } from "@repo/gpx"
import { SegmentId, SegmentSelection, SegmentsQuery } from "@repo/validation"
import { NextResponse } from "next/server"
import { profileRead, profileWrite } from "../request"

export const GET = profileRead(SegmentsQuery, getSegments)
export const POST = profileWrite(SegmentSelection, async (owner, input) => {
  const result = await createSegment(owner, input, { defineSegment, matchSegment })
  return result && "error" in result ? NextResponse.json(result, { status: 422 }) : result
})
export const DELETE = profileWrite(SegmentId, deleteSegment)
