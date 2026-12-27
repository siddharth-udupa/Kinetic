import { Ionicons } from "@expo/vector-icons"
import { useRouter } from "expo-router"
import { Text, View } from "react-native"
import { SafeAreaView } from "react-native-safe-area-context"
import { useTheme } from "@/hooks/useTheme"
import PageHeader from "./PageHeader"

export default function InboxEmpty({ title }: { title: "Messages" | "Notifications" }) {
  const router = useRouter()
  const { colors } = useTheme()
  const messages = title === "Messages"

  return (
    <SafeAreaView edges={["left", "right", "bottom"]} style={{ flex: 1, backgroundColor: colors.surface, paddingBottom: 6 }}>
      <PageHeader title={title} onBack={() => router.dismissTo("/(app)/dashboard")} />
      <View className="flex-1 items-center justify-center px-8 pb-12">
        <Ionicons name={messages ? "chatbubble-ellipses-outline" : "notifications-outline"}
          color={colors.accent} size={44} />
        <Text className="mt-5 text-center text-xl font-bold text-ink">
          {messages ? "No messages yet" : "You’re all caught up"}
        </Text>
        <Text className="mt-2 text-center text-base text-ink-secondary">
          {messages ? "Your conversations will appear here." : "New notifications will appear here."}
        </Text>
      </View>
    </SafeAreaView>
  )
}
