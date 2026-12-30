import BottomSheet, { BottomSheetScrollView, type BottomSheetProps } from "@gorhom/bottom-sheet"
import type React from "react"
import { useEffect } from "react"
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native"
import { Ionicons } from "@expo/vector-icons"
import Animated, { useAnimatedStyle, useReducedMotion, useSharedValue, withTiming } from "react-native-reanimated"
import { useSafeAreaInsets } from "react-native-safe-area-context"
import { useTheme } from "@/hooks/useTheme"
import { easeOutCubic } from "@/lib/motion"

type IconName = keyof typeof Ionicons.glyphMap

function renderModalIcon(icon: React.ReactNode, size: number, color: string) {
  if (typeof icon !== "string") return icon

  const name = Object.hasOwn(Ionicons.glyphMap, icon) ? (icon as IconName) : "help"
  return <Ionicons name={name} size={size} color={color}
    style={{ includeFontPadding: false, lineHeight: size, textAlign: "center" }} />
}

export type ModalButtonVariant =
  | "primary"
  | "secondary"
  | "destructive"
  | "outline"
  | "ghost"

export type ModalButtonConfig = {
  label: string
  onPress: () => void | Promise<void>
  variant?: ModalButtonVariant
  isLoading?: boolean
  disabled?: boolean
  icon?: React.ReactNode
}

type CardProps = {
  presentation?: "card"
  visible: boolean
  title: string
  description?: React.ReactNode
  primaryButton?: ModalButtonConfig
  secondaryButton?: ModalButtonConfig

  /* Convenience props, for callers that do not want to build a config object. */
  primaryText?: string
  onPrimaryPress?: () => void | Promise<void>
  primaryVariant?: ModalButtonVariant
  isPrimaryLoading?: boolean

  secondaryText?: string
  onSecondaryPress?: () => void | Promise<void>
  secondaryVariant?: ModalButtonVariant
  isSecondaryLoading?: boolean

  onClose?: () => void
  closeOnBackdropPress?: boolean
  icon?: React.ReactNode
  iconVariant?: "default" | "warning" | "danger" | "success" | "info"
  className?: string
}

type SheetProps = {
  // Nested sheets may step back on system Back but exit entirely via ×.
  onCloseButton?: () => void
  presentation: "sheet"
  visible: boolean
  title: string
  children: React.ReactNode
  onClose: () => void
}

type FullscreenProps = {
  presentation: "fullscreen"
  visible: boolean
  children: React.ReactNode
  onShow?: () => void
  onClose: () => void
}

// Docked sheets keep the map interactive. A fixed set of stops allows a screen
// to provide its own handle and BottomSheetScrollView with sticky content.
type FixedSheetProps = {
  presentation: "docked"
  visible: boolean
  sheetRef: React.Ref<BottomSheet>
  snapPoints: (number | string)[]
} & Pick<BottomSheetProps, "children" | "index" | "animatedIndex" | "animatedPosition" | "style" | "handleComponent" | "animationConfigs">

type DockedSheetProps = {
  presentation: "docked"
  visible: boolean
  children: React.ReactNode
  collapsedHeight: number
  topInset: number
  expanded: boolean
  onExpandedChange: (expanded: boolean) => void
  animatedPosition?: BottomSheetProps["animatedPosition"]
}

export type ActionModalProps = CardProps | SheetProps | FullscreenProps | FixedSheetProps | DockedSheetProps

const dockedDefaults: Omit<BottomSheetProps, "children"> = {
  accessible: false,
  enableContentPanningGesture: true,
  enableOverDrag: false,
  animateOnMount: false,
  activeOffsetY: [-8, 8],
}

export function ActionModal(props: ActionModalProps) {
  const insets = useSafeAreaInsets()
  const reduced = useReducedMotion()
  const { colors } = useTheme()
  if (!props.visible) return null
  if (props.presentation === "docked" && "snapPoints" in props) {
    return (
      <BottomSheet {...dockedDefaults}
        ref={props.sheetRef}
        index={props.index}
        snapPoints={props.snapPoints}
        enableDynamicSizing={false}
        animatedIndex={props.animatedIndex}
        animatedPosition={props.animatedPosition}
        animationConfigs={props.animationConfigs}
        backgroundComponent={null}
        handleComponent={props.handleComponent}
        style={props.style}
      >
        {props.children}
      </BottomSheet>
    )
  }
  if (props.presentation === "docked") {
    return (
      <BottomSheet {...dockedDefaults}
        index={props.expanded ? 1 : 0}
        snapPoints={[props.collapsedHeight]}
        enableDynamicSizing
        topInset={props.topInset}
        animatedPosition={props.animatedPosition}
        onChange={index => props.onExpandedChange(index > 0)}
        backgroundStyle={{ backgroundColor: colors.surface, borderRadius: 22 }}
        handleIndicatorStyle={{ backgroundColor: colors.lineStrong, width: 42 }}
        style={{ shadowColor: colors.ink, shadowOpacity: 0.12, shadowRadius: 12, elevation: 8 }}
      >
        <BottomSheetScrollView
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
          contentContainerStyle={{ paddingLeft: insets.left + 16, paddingRight: insets.right + 16 }}
        >
          {props.children}
        </BottomSheetScrollView>
      </BottomSheet>
    )
  }
  const fullscreen = props.presentation === "fullscreen"
  const sheet = props.presentation === "sheet"
  const dismiss = "closeOnBackdropPress" in props && props.closeOnBackdropPress === false ? undefined : props.onClose

  return (
    <Modal visible transparent statusBarTranslucent navigationBarTranslucent
      animationType={fullscreen || reduced ? "none" : "fade"}
      onShow={fullscreen ? props.onShow : undefined}
      onRequestClose={() => dismiss?.()}>
      {fullscreen ? props.children : (
        <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : "height"}
          style={{ flex: 1, backgroundColor: colors.overlay }}>
          <View style={{ flex: 1, paddingTop: insets.top + 16,
            paddingBottom: sheet ? 0 : insets.bottom + 16,
            justifyContent: sheet ? "flex-end" : "center" }}>
            <Pressable accessible={false} style={StyleSheet.absoluteFill} onPress={dismiss} />
            {sheet ? (
              <SheetSurface reduced={reduced} bottom={insets.bottom} surface={colors.surface}>
                <View className="flex-row items-center gap-3 pb-2">
                  <Text accessibilityRole="header" className="flex-1 text-lg font-bold text-ink">{props.title}</Text>
                  <Pressable accessibilityRole="button" accessibilityLabel="Close" onPress={props.onCloseButton ?? props.onClose}
                    style={styles.close}>
                    {renderModalIcon("close", 22, colors.ink)}
                  </Pressable>
                </View>
                {props.children}
              </SheetSurface>
            ) : (
              <View className="items-center px-5" style={{ maxHeight: "100%" }} pointerEvents="box-none">
                <ActionCard {...props} />
              </View>
            )}
          </View>
        </KeyboardAvoidingView>
      )}
    </Modal>
  )
}

// A layout entrance can pin the initial sheet dimensions when a form or
// fetched detail replaces a shorter view. Animate only its visual offset.
function SheetSurface({ reduced, bottom, surface, children }: {
  reduced: boolean, bottom: number, surface: string, children: React.ReactNode
}) {
  const progress = useSharedValue(reduced ? 1 : 0)
  useEffect(() => {
    progress.value = reduced ? 1 : withTiming(1, { duration: 190, easing: easeOutCubic })
  }, [reduced, progress])
  const motion = useAnimatedStyle(() => ({
    opacity: progress.value, transform: [{ translateY: (1 - progress.value) * 14 }],
  }))
  return (
    <Animated.View style={[{ backgroundColor: surface, maxHeight: "94%", borderTopLeftRadius: 24,
      borderTopRightRadius: 24, paddingHorizontal: 18, paddingTop: 10, paddingBottom: bottom + 16 }, motion]}>
      {children}
    </Animated.View>
  )
}

function ActionCard({
  title,
  description,
  primaryButton,
  secondaryButton,
  primaryText,
  onPrimaryPress,
  primaryVariant = "primary",
  isPrimaryLoading = false,
  secondaryText,
  onSecondaryPress,
  secondaryVariant = "outline",
  isSecondaryLoading = false,
  onClose,
  icon,
  iconVariant = "default",
  className = "",
}: CardProps) {
  const { colors } = useTheme()

  const resolvedPrimary: ModalButtonConfig | null = primaryButton
    ? primaryButton
    : onPrimaryPress || primaryText
      ? {
          label: primaryText || "Confirm",
          onPress: onPrimaryPress || (() => {}),
          variant: primaryVariant,
          isLoading: isPrimaryLoading,
        }
      : null

  const resolvedSecondary: ModalButtonConfig | null = secondaryButton
    ? secondaryButton
    : onSecondaryPress || secondaryText
      ? {
          label: secondaryText || "Cancel",
          onPress: onSecondaryPress || (() => {}),
          variant: secondaryVariant,
          isLoading: isSecondaryLoading,
        }
      : null

  const renderIcon = () => {
    if (!icon) return null

    let bgClass = "bg-accent-soft"
    let iconColor = colors.accent

    if (iconVariant === "danger") {
      bgClass = "bg-danger-soft"
      iconColor = colors.danger
    } else if (iconVariant === "warning") {
      bgClass = "bg-warning-soft"
      iconColor = colors.warning
    } else if (iconVariant === "success") {
      bgClass = "bg-success-soft"
      iconColor = colors.success
    } else if (iconVariant === "info") {
      bgClass = "bg-info-soft"
      iconColor = colors.info
    }

    return (
      <View className="items-center mb-4">
        <View className={`w-14 h-14 rounded-full items-center justify-center ${bgClass}`}>
          {renderModalIcon(icon, 28, iconColor)}
        </View>
      </View>
    )
  }

  const getButtonStyles = (variant: ModalButtonVariant = "primary") => {
    switch (variant) {
      case "destructive":
        return {
          container: "bg-danger-solid border border-transparent active:bg-danger-hover",
          text: "text-on-accent font-bold",
          spinnerColor: colors.onAccent,
        }
      case "secondary":
        return {
          container: "bg-ink border border-transparent active:bg-ink-secondary",
          text: "text-ink-inverse font-bold",
          spinnerColor: colors.inkInverse,
        }
      case "outline":
        return {
          container: "bg-surface-muted border border-line-strong active:bg-surface-muted-hover",
          text: "text-ink font-semibold",
          spinnerColor: colors.inkMuted,
        }
      case "ghost":
        return {
          container: "bg-transparent border border-transparent active:bg-surface-muted",
          text: "text-ink-secondary font-semibold",
          spinnerColor: colors.inkMuted,
        }
      default:
        return {
          container: "bg-accent border border-transparent active:opacity-90 shadow-xs",
          text: "text-on-accent font-bold",
          spinnerColor: colors.onAccent,
        }
    }
  }

  const renderButton = (btn: ModalButtonConfig, isFullWidth = false) => {
    const variantStyle = getButtonStyles(btn.variant)
    const isDisabled = btn.disabled || btn.isLoading

    return (
      <TouchableOpacity
        accessibilityRole="button"
        key={btn.label}
        onPress={btn.onPress}
        disabled={isDisabled}
        className={`py-3.5 px-2 rounded-xl flex-row items-center justify-center ${variantStyle.container} ${
          isFullWidth ? "w-full" : "flex-1"
        } ${isDisabled ? "opacity-50" : ""}`}
        activeOpacity={0.8}
      >
        {btn.isLoading ? (
          <ActivityIndicator size="small" color={variantStyle.spinnerColor} />
        ) : (
          <View className="flex-row items-center justify-center">
            {btn.icon && (
              <View className="mr-2">
                {renderModalIcon(btn.icon, 18, variantStyle.spinnerColor)}
              </View>
            )}
            <Text className={`shrink text-center text-base ${variantStyle.text}`}>
              {btn.label}
            </Text>
          </View>
        )}
      </TouchableOpacity>
    )
  }

  return (
    <View style={{ backgroundColor: colors.surface, maxHeight: "100%" }}
      className={`rounded-3xl w-full max-w-sm border border-line-muted shadow-2xl ${className}`}>
      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ padding: 22 }} bounces={false}>
        {onClose && (
          <TouchableOpacity
            onPress={onClose}
            style={styles.close}
            className="absolute top-1 right-1 z-10 rounded-full active:opacity-75"
            accessibilityLabel="Close modal"
          >
            {renderModalIcon("close", 20, colors.inkMuted)}
          </TouchableOpacity>
        )}

        {renderIcon()}

        <Text className="text-ink text-xl font-bold text-center mb-2 px-3">
          {title}
        </Text>

        {description ? (
          typeof description === "string" ? (
            <Text className="text-ink-secondary text-sm font-normal text-center leading-5 mb-6">
              {description}
            </Text>
          ) : (
            <View className="mb-6">{description}</View>
          )
        ) : (
          <View className="mb-4" />
        )}

        <View className="w-full">
          {resolvedPrimary && resolvedSecondary ? (
            <View className="flex-row items-center space-x-3 gap-3">
              {renderButton(resolvedSecondary, false)}
              {renderButton(resolvedPrimary, false)}
            </View>
          ) : resolvedPrimary ? (
            renderButton(resolvedPrimary, true)
          ) : resolvedSecondary ? (
            renderButton(resolvedSecondary, true)
          ) : null}
        </View>
      </ScrollView>
    </View>
  )
}

export default ActionModal

const styles = StyleSheet.create({
  close: { width: 44, height: 44, alignItems: "center", justifyContent: "center" },
})
