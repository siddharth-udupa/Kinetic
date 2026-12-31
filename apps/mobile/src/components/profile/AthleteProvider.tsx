import type { ProfileHeader } from "@repo/types"
import { createContext, type ReactNode, useContext, useReducer } from "react"
import { useProfileData, useProfileScope } from "@/hooks/useProfile"
import type { User } from "@/lib/auth-client"

function useAthleteData(account: User) {
  const scope = useProfileScope(account.id, true)
  const profile = useProfileData<ProfileHeader>(scope, "profile")
  const [progress, refreshProgress] = useReducer((value: number) => value + 1, 0)
  const [photos, refreshPhotos] = useReducer((value: number) => value + 1, 0)
  const photoScope = { ...scope, revision: `${scope.revision}/photos/${photos}` }
  const [segments, refreshSegments] = useReducer((value: number) => value + 1, 0)
  const segmentScope = { ...scope, revision: `${scope.revision}/segments/${segments}` }
  const [gear, refreshGear] = useReducer((value: number) => value + 1, 0)
  const gearScope = { ...scope, revision: `${scope.revision}/gear/${gear}` }
  const moreRevision = `${scope.revision}/segments/${segments}/gear/${gear}`
  const user = profile.data ? { ...account, name: profile.data.name, image: profile.data.image } : account
  return { scope, profile, user, progress, refreshProgress, photoScope, refreshPhotos, segmentScope, refreshSegments, gearScope, refreshGear, moreRevision }
}

const AthleteContext = createContext<ReturnType<typeof useAthleteData> | null>(null)

// One in-memory header for the signed-in stack, including Home and activity
// detail. The parent remounts this provider when the session owner changes.
export function AthleteProvider({ account, children }: { account: User, children: ReactNode }) {
  const athlete = useAthleteData(account)
  return <AthleteContext.Provider value={athlete}>{children}</AthleteContext.Provider>
}

export function useAthlete() {
  const athlete = useContext(AthleteContext)
  if (!athlete) throw new Error("Missing athlete provider")
  return athlete
}
