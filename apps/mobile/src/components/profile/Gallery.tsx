import { Ionicons } from "@expo/vector-icons"
import type { ActivityThumbnail } from "@repo/types"
import { Image } from "expo-image"
import { useRouter } from "expo-router"
import { ActivityIndicator, FlatList, Pressable, View } from "react-native"
import { FeedText } from "@/components/FeedText"
import { Loading } from "@/components/ui/loading/Skeleton"
import { type ProfileScope, useProfilePages, useProfileRefresh } from "@/hooks/useProfile"
import { useTheme } from "@/hooks/useTheme"
import { type ProfileChrome, ReadFailure, TextAction } from "./ProfileUI"

export function photoRows(items: ActivityThumbnail[]) {
  const rows: ActivityThumbnail[][] = []
  for (let i = 0; i < items.length; i += 3) rows.push(items.slice(i, i + 3))
  return rows
}

export function PhotoRow({ row, offset, open, compact = false }: {
  row: ActivityThumbnail[], offset: number, open: (item: ActivityThumbnail) => void, compact?: boolean
}) {
  return (
    <View className={compact ? "mb-2 flex-row gap-2" : "mb-1 flex-row gap-1"}>
      {[0, 1, 2].map(index => {
        const photo = row[index]
        if (!photo) return <View key={index} className="flex-1" />
        return (
          <Pressable key={photo.id} onPress={() => open(photo)} accessibilityRole={compact ? "button" : "link"}
            accessibilityLabel={`Photo ${offset + index + 1} · ${photo.title}`}
            accessibilityHint={compact ? "Open photo" : "Open the photo and its activity"}
            className="flex-1 overflow-hidden bg-surface-muted active:opacity-70"
            style={{ aspectRatio: 3 / 4, borderRadius: compact ? 10 : 0 }}>
            <Image source={photo.thumbnail} style={{ width: "100%", height: "100%" }}
              contentFit="cover" cachePolicy="none" recyclingKey={photo.id} />
          </Pressable>
        )
      })}
    </View>
  )
}

type GalleryItem = "tabs" | ActivityThumbnail[]

export function Gallery({ chrome, scope, chooseActivity }: {
  chrome: ProfileChrome, scope: ProfileScope, chooseActivity: () => void
}) {
  const router = useRouter()
  const { colors } = useTheme()
  const result = useProfilePages<ActivityThumbnail>(scope, "profile/photos")
  const { loading, error, data } = result
  const refresh = useProfileRefresh(scope, loading)
  const rows: GalleryItem[] = ["tabs", ...(!loading && !error && data ? photoRows(data.items) : [])]
  function open(photo: ActivityThumbnail) {
    router.push({ pathname: "/activities/[id]", params: { id: photo.activityId, photo: photo.id } })
  }

  return (
    <FlatList<GalleryItem> data={rows} ListHeaderComponent={chrome.identity} stickyHeaderIndices={[1]}
      contentContainerStyle={{ paddingBottom: 28 }} {...refresh}
      keyExtractor={row => row === "tabs" ? row : row[0].id}
      renderItem={({ item, index }) => item === "tabs" ? chrome.tabs :
        <PhotoRow row={item} offset={(index - 1) * 3} open={open} />}
      ListFooterComponent={
        loading ? (
          <Loading label="Loading your gallery">
            <View className="flex-row gap-1 pt-1">
              {[0, 1, 2].map(index => <View key={index} className="flex-1 bg-line" style={{ aspectRatio: 3 / 4 }} />)}
            </View>
          </Loading>
        ) : error ? <ReadFailure label="your gallery" retry={result.retry} /> : (
          <View className="items-center px-5 pt-3">
            {data?.next && (result.loadingMore ? <ActivityIndicator color={colors.accent} /> :
              <TextAction label={result.moreError ? "Retry loading photos" : "Load more photos"} onPress={result.loadMore} />)}
            {!data?.items.length && (
              <View className="items-center gap-2 pb-2 pt-5">
                <Ionicons name="images-outline" size={34} color={colors.inkMuted} />
                <FeedText weight="700" className="text-center text-lg text-ink">Your activity photos</FeedText>
                <FeedText className="text-center text-sm leading-5 text-ink-secondary">
                  Choose an activity and tap Add photo in Overview. Only you can see your gallery.
                </FeedText>
              </View>
            )}
            <TextAction label="Choose an activity" onPress={chooseActivity} chevron />
          </View>
        )
      }
    />
  )
}
