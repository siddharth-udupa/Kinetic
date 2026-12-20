import { z } from "@repo/validation"
import { useRouter } from "expo-router"
import { type ReactNode, useEffect, useState } from "react"
import { ActivityIndicator, Pressable, Text } from "react-native"
import { SafeAreaView } from "react-native-safe-area-context"
import { useTheme } from "@/hooks/useTheme"
import RecoveryScreen from "./RecoveryScreen"

type DetailProps<T> = {
  kind: "activity" | "route"
  id: string
  load: (id: string, signal: AbortSignal) => Promise<T>
  children: (data: T) => ReactNode
}

type Result<T> = { data: T } | { status: number }

const detailId = z.uuid()

function failureDescription(status: number) {
  if (status === 401) return "Your session may have expired. Try again or sign back in."
  if (status >= 500) return "The server couldn't complete your request. Try again in a few minutes."
  return "Check your connection and try again."
}

// The caller keys this by ID so another link never displays the previous item.
export default function DetailLoader<T>({ kind, id, load, children }: DetailProps<T>) {
  const { colors } = useTheme()
  const router = useRouter()
  const [result, setResult] = useState<Result<T>>()
  const valid = detailId.safeParse(id).success

  useEffect(() => {
    if (!valid || result) return
    const controller = new AbortController()
    const { signal } = controller
    const timer = setTimeout(() => {
      controller.abort()
      setResult({ status: 0 })
    }, 15000)

    load(id, signal).then(data => {
      if (!signal.aborted) setResult(data ? { data } : { status: 500 })
    }).catch(error => {
      if (!signal.aborted) setResult({ status: error?.status ?? 0 })
    }).finally(() => clearTimeout(timer))

    return () => {
      clearTimeout(timer)
      controller.abort()
    }
  }, [valid, id, load, result])

  if (result && "data" in result) return children(result.data)

  const exit = kind === "route"
    ? { label: "My routes", onPress: () => router.dismissTo("/routes") }
    : { label: "Go to dashboard", onPress: () => router.dismissTo("/dashboard") }

  if (!valid || result?.status === 404 || result?.status === 403) {
    return (
      <RecoveryScreen
        title={`We couldn't find this ${kind}`}
        description={`Check the link. This ${kind} may have been deleted or belong to another account.`}
        primary={exit}
      />
    )
  }

  if (result) {
    return (
      <RecoveryScreen
        title={`We couldn't load this ${kind}`}
        description={failureDescription(result.status)}
        primary={{ label: "Try again", onPress: () => setResult(undefined) }}
        secondary={exit}
      />
    )
  }

  return (
    <SafeAreaView style={{ flex: 1, alignItems: "center", justifyContent: "center", backgroundColor: colors.page }}>
      <ActivityIndicator size="large" color={colors.accent} />
      <Pressable accessibilityRole="button" className="mt-3 min-h-12 justify-center px-6 active:opacity-75"
        onPress={() => router.canGoBack() ? router.back() : exit.onPress()}>
        <Text className="font-semibold text-accent-text">Go back</Text>
      </Pressable>
    </SafeAreaView>
  )
}
