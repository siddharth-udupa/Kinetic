import { useRouter } from "expo-router"
import RecoveryScreen from "@/components/ui/RecoveryScreen"

export default function NotFound() {
  const router = useRouter()
  return (
    <RecoveryScreen
      title="We couldn't find this screen"
      description="The link may be incomplete or out of date. Check the link or start from home."
      primary={{ label: "Go home", onPress: () => router.replace("/") }}
    />
  )
}
