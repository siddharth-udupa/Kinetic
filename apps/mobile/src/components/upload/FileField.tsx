import { requireOptionalNativeModule } from "expo"
import { File } from "expo-file-system"
import { CloudUpload, FileCheck2, X } from "lucide-react-native"
import { Platform, Pressable, Text, View } from "react-native"
import Animated, { FadeIn } from "react-native-reanimated"
import { gpxFileError } from "@repo/validation/upload"
import { useTheme } from "@/hooks/useTheme"
import type { TrackFile } from "@/lib/gpxUpload"

export default function FileField({ file, select, error }: {
  file: TrackFile | null
  select: (file: TrackFile | null, error: string) => void
  error: string
}) {
  const { colors } = useTheme()
  async function choose() {
    try {
      // Older development builds can still open the app and use manual entry.
      if (Platform.OS !== "web" && !requireOptionalNativeModule("ExpoDocumentPicker")) {
        select(null, "Rebuild and install the app to enable GPX file selection.")
        return
      }
      const { getDocumentAsync } = require("expo-document-picker") as typeof import("expo-document-picker")
      // Providers report GPX as XML, generic binary or a vendor MIME type.
      const result = await getDocumentAsync({ type: "*/*", copyToCacheDirectory: true, base64: false })
      if (result.canceled) return
      const asset = result.assets[0]
      const source = asset.file ?? new File(asset.uri)
      const next = { name: asset.name, size: asset.size ?? source.size, text: () => source.text() }
      const problem = gpxFileError(next)
      select(problem ? null : next, problem)
    } catch {
      select(null, "Couldn’t open that file. Choose it again and retry.")
    }
  }

  return (
    <View className="gap-2">
      <View className="border-2 border-dashed rounded-xl bg-surface-muted" style={{ borderColor: error ? colors.danger : colors.lineStrong }}>
        <Pressable accessibilityRole="button" onPress={choose} className="py-6 px-10 active:bg-accent-soft">
          <Animated.View key={file?.name ?? ""} entering={FadeIn.duration(180)} style={{ alignItems: "center", gap: 5 }}>
            {file ? <FileCheck2 size={32} color={colors.successText} /> : <CloudUpload size={36} color={colors.accent} />}
            <Text numberOfLines={1} ellipsizeMode="middle" className="text-lg font-bold text-ink">{file?.name ?? "Choose a GPX file"}</Text>
            <Text className="text-ink-secondary">{file ? file.size < 1024 ? `${file.size} bytes` :
              file.size < 1000000 ? `${(file.size / 1000).toFixed(1)} KB` : `${(file.size / 1000000).toFixed(1)} MB` : "Up to 10 MB"}</Text>
            {file && <Text className="font-semibold text-accent-text">Replace file</Text>}
          </Animated.View>
        </Pressable>
        {file && <Pressable accessibilityRole="button" accessibilityLabel="Remove file" onPress={() => select(null, "")}
          className="absolute top-0 right-0 p-3"><X size={20} color={colors.inkSecondary} /></Pressable>}
      </View>
      {error && <Text accessibilityRole="alert" className="text-danger-text">{error}</Text>}
    </View>
  )
}
