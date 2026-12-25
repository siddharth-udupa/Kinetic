import { Geist_400Regular } from "@expo-google-fonts/geist/400Regular"
import { Geist_500Medium } from "@expo-google-fonts/geist/500Medium"
import { Geist_600SemiBold } from "@expo-google-fonts/geist/600SemiBold"
import { Geist_700Bold } from "@expo-google-fonts/geist/700Bold"
import { Geist_800ExtraBold } from "@expo-google-fonts/geist/800ExtraBold"
import { useFonts } from "expo-font"
import { createContext, type ReactNode, useContext } from "react"
import { Text, type TextProps } from "react-native"

const faces = {
  "400": "Geist_400Regular",
  "500": "Geist_500Medium",
  "600": "Geist_600SemiBold",
  "700": "Geist_700Bold",
  "800": "Geist_800ExtraBold",
}

const FontsReady = createContext(false)

export function FeedFonts({ children }: { children: ReactNode }) {
  const [loaded] = useFonts({ Geist_400Regular, Geist_500Medium, Geist_600SemiBold, Geist_700Bold, Geist_800ExtraBold })
  return <FontsReady.Provider value={loaded}>{children}</FontsReady.Provider>
}

export function FeedText({ weight = "400", style, ...props }: TextProps & { weight?: keyof typeof faces }) {
  const loaded = useContext(FontsReady)
  const font = loaded ? { fontFamily: faces[weight] } : { fontWeight: weight }
  return <Text {...props} style={[font, style]} />
}
