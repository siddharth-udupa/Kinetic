import { Image } from "expo-image"
import type { SharedAthlete } from "@repo/types"
import { View } from "react-native"
import { FeedText } from "@/components/FeedText"

export function AthleteCard({ name, image, username, bio }: Pick<SharedAthlete, "name" | "username" | "image" | "bio">) {
  return (
    <View className="rounded-2xl bg-surface-muted px-4 py-4">
      <AthleteBadge name={name} image={image} username={username} />
      {!!bio && <FeedText className="mt-3 text-base leading-[22px] text-ink">{bio}</FeedText>}
    </View>
  )
}

export function AthleteBadge({ name, image, username, size = 64 }: {
  name: string, image?: string | null, username?: string | null, size?: number
}) {
  const initials = name.trim().split(/\s+/).slice(0, 2).map(part => Array.from(part)[0]).join("").toUpperCase()
  return (
    <View className="flex-row items-center gap-3">
      <View className="items-center justify-center overflow-hidden rounded-full bg-accent-soft"
        style={{ width: size, height: size }}>
        <FeedText weight="800" className="text-accent-text" style={{ fontSize: size / 3 }}>{initials}</FeedText>
        {!!image && <Image source={image} cachePolicy="none"
          style={{ position: "absolute", width: size, height: size }} />}
      </View>
      <View className="min-w-0 flex-1">
        <FeedText accessibilityRole="header" weight="800" className="tracking-tight text-ink"
          style={{ fontSize: size < 50 ? 16 : 23 }}>{name}</FeedText>
        {!!username && <FeedText className="mt-0.5 text-sm text-ink-secondary">@{username}</FeedText>}
      </View>
    </View>
  )
}
