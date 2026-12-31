import { MAX_PHOTO_BYTES } from "@repo/validation"
import { requireOptionalNativeModule } from "expo"
import { Directory, File as NativeFile, Paths } from "expo-file-system"
import { Platform } from "react-native"

export type SelectedPhoto = { base64: string, uri: string }

function readBrowserPhoto(file: File) {
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(String(reader.result).split(",")[1])
    reader.onerror = () => reject(reader.error)
    reader.readAsDataURL(file)
  })
}

export async function choosePhoto(): Promise<SelectedPhoto | undefined> {
  if (Platform.OS !== "web" && !requireOptionalNativeModule("ExpoDocumentPicker")) {
    throw new Error("Update the app to enable photo selection.")
  }
  const { getDocumentAsync } = require("expo-document-picker") as typeof import("expo-document-picker")
  const result = await getDocumentAsync({
    type: ["image/jpeg", "image/png", "image/webp"], copyToCacheDirectory: true, base64: false,
  })
  const asset = result.assets?.[0]
  if (!asset) return
  const file = asset.file ?? new NativeFile(asset.uri)
  try {
    if (file.size > MAX_PHOTO_BYTES) throw new Error("Choose a photo up to 8 MB.")
    const base64 = file instanceof NativeFile ? await file.base64() : await readBrowserPhoto(file)
    const mime = base64.startsWith("/9j/") ? "image/jpeg" : base64.startsWith("iVBORw0KGgo") ? "image/png"
      : base64.startsWith("UklGR") ? "image/webp" : null
    if (!mime) throw new Error("Choose a JPEG, PNG or WebP photo.")
    return { base64, uri: `data:${mime};base64,${base64}` }
  } finally {
    if (asset.file) URL.revokeObjectURL(asset.uri)
    else if (file instanceof NativeFile) {
      // Only discard the picker-created copy in this app's cache. It can
      // still contain the original metadata even when an upload is rejected.
      try {
        if (file.parentDirectory.uri === new Directory(Paths.cache, "DocumentPicker").uri) file.delete()
      } catch {
        // A temporary file can already have been evicted by the OS.
      }
    }
  }
}
