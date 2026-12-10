// Expo inlines public variables referenced with static dot notation.
const apiUrl = process.env.EXPO_PUBLIC_API_URL?.trim()

if (!apiUrl) {
  throw new Error("Missing EXPO_PUBLIC_API_URL. Set it to the backend URL in apps/mobile/.env or in the Expo build environment.")
}

export const API_URL = apiUrl
