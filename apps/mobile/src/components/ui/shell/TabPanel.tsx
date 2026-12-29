import { type ReactNode, useEffect, useState } from "react"
import { Platform, StyleSheet, View } from "react-native"

// Keep native views attached at their original size. Changing the key or
// collapsing the layout tears down map surfaces even during a quick round trip.
export function TabPanel({ active, children }: { active: boolean, children: ReactNode }) {
  const [visited, setVisited] = useState(active)
  useEffect(() => {
    if (active && !visited) setVisited(true)
  }, [active, visited])
  if (!active && !visited) return null

  return (
    <View
      collapsable={false}
      style={[StyleSheet.absoluteFill, !active && styles.hidden]}
      pointerEvents={active ? "auto" : "none"}
      accessibilityElementsHidden={!active}
      importantForAccessibility={active ? "auto" : "no-hide-descendants"}
    >
      {children}
    </View>
  )
}

const styles = StyleSheet.create({
  hidden: Platform.OS === "web" ? { display: "none" } : { opacity: 0 },
})
