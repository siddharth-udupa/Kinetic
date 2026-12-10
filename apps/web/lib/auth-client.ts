import { createAuthClient } from "better-auth/react"

export const authClient = createAuthClient({
  // The web app serves /api/auth on its own origin by default.
  baseURL: process.env.NEXT_PUBLIC_BETTER_AUTH_URL,
})

export const {
  signIn,
  signUp,
  signOut,
  useSession,
} = authClient
