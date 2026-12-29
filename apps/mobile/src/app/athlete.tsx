import { useLocalSearchParams, useRouter } from "expo-router"
import { useEffect } from "react"
import AppOpeningScreen from "@/components/ui/loading/AppOpeningScreen"
import { rememberAthlete } from "@/lib/athleteLink"

// Handle cold starts and signed-out visits through the usual account gate.
// The authenticated dashboard resolves the card, never this entry route.
export default function AthleteLink() {
  const router = useRouter()
  const { id } = useLocalSearchParams()
  useEffect(() => {
    rememberAthlete(id)
    router.replace("/")
  }, [id, router])
  return <AppOpeningScreen />
}
