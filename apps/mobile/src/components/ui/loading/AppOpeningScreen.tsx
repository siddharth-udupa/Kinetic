import { View } from "react-native"
import { APP_NAME } from "@repo/shared"
import { BrandMark } from "@/components/ui/shell/Navigation"
import { Loading } from "./Skeleton"

export default function AppOpeningScreen() {
  return (
    <View className="flex-1 items-center justify-center bg-page">
      <Loading label={`Opening ${APP_NAME}`}>
        <BrandMark />
      </Loading>
    </View>
  )
}
