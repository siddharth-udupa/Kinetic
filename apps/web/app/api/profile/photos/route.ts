import { addActivityPhoto, canAddPhoto, deleteActivityPhoto, getActivityPhotos } from "@repo/db"
import { ActivityPhotoQuery, ActivityPhotoUpload, GalleryQuery, PHOTO_BODY_LIMIT } from "@repo/validation"
import { NextResponse } from "next/server"
import { PHOTO_ERROR, workoutPhoto } from "@/lib/athlete-photo"
import { profileRead, profileWrite } from "../request"

export const GET = profileRead(GalleryQuery, getActivityPhotos)

export const POST = profileWrite(ActivityPhotoUpload, async (owner, { activityId, photo }) => {
  if (!await canAddPhoto(owner, activityId)) return null
  const processed = await workoutPhoto(photo)
  if (!processed) return NextResponse.json({ error: PHOTO_ERROR }, { status: 422 })
  return addActivityPhoto(owner, activityId, processed)
}, PHOTO_BODY_LIMIT)

export const DELETE = profileWrite(ActivityPhotoQuery, deleteActivityPhoto)
