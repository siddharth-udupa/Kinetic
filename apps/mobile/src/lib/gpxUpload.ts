import { gpxFileError, gpxTitle } from "@repo/validation/upload"

export type TrackFile = { name: string; size: number; text: () => Promise<string> }

export async function gpxUpload(file: TrackFile, title: string, description: string) {
  const problem = gpxFileError(file)
  if (problem) throw new Error(problem)
  const xmlContent = await file.text().catch(() => {
    throw new Error("Couldn’t read this file. Choose it again and retry.")
  })
  if (!xmlContent.trim()) throw new Error("This file is empty. Choose another GPX file.")
  return {
    source: "gpx" as const,
    data: { title: title.trim() || gpxTitle(file.name), description: description.trim() || null, xmlContent },
  }
}
