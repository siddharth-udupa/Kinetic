"use client"

import type { ThemeScheme } from "@repo/shared"
import type { OnboardingPrefs } from "@repo/units"
import { useCallback, useEffect, useRef, useState } from "react"
import { useRouter } from "next/navigation"
import { useTheme } from "@/hooks/useTheme"
import ProgressHeader from "./ProgressHeader"
import WelcomeSlide from "./WelcomeSlide"
import UsernameSlide from "./UsernameSlide"
import UnitsSystemSlide from "./UnitsSystemSlide"
import UnitsDetailSlide from "./UnitsDetailSlide"
import AppearanceSlide from "./AppearanceSlide"
import ReviewSlide from "./ReviewSlide"

/** Slide order. The username slide sits at index 1 so index 0 is the welcome. */
const SLIDE = {
  welcome: 0,
  username: 1,
  unitsSystem: 2,
  unitsDetail: 3,
  appearance: 4,
  review: 5,
} as const

const TOTAL_SLIDES = 6

const SKIP_DISABLED_ON: readonly number[] = [SLIDE.welcome, SLIDE.username]

function clamp(index: number) {
  return Math.min(Math.max(index, 0), TOTAL_SLIDES - 1)
}

type Props = {
  destination: string
  userName: string
  initialPrefs: OnboardingPrefs
}

export default function OnboardingFlow({ destination, userName, initialPrefs }: Props) {
  const router = useRouter()
  const { vars, scheme, setScheme } = useTheme()

  const [currentSlide, setCurrentSlide] = useState<number>(SLIDE.welcome)
  const [username, setUsername] = useState("")
  const [savedUsername, setSavedUsername] = useState("")
  const [prefs, setPrefs] = useState<OnboardingPrefs>(initialPrefs)
  const [isSavingUsername, setIsSavingUsername] = useState(false)
  const [isFinishing, setIsFinishing] = useState(false)
  const [finishError, setFinishError] = useState<string | null>(null)
  const usernameFormRef = useRef<HTMLFormElement>(null)
  const hasUsername = savedUsername !== "" && username === savedUsername

  // The saved theme is what this page edits, so the app is put on it before the
  // picker is drawn. Refs, not state: both are read in the unmount cleanup, where
  // a state flag would re-run the effect.
  const didCommit = useRef(false)
  const didSeed = useRef(false)
  const didPreview = useRef(false)

  useEffect(() => {
    if (didSeed.current) return
    didSeed.current = true
    if (scheme !== initialPrefs.theme) setScheme(initialPrefs.theme)
  }, [scheme, initialPrefs.theme, setScheme])

  /* The preview is a draft of the app's scheme, not a private one: leaving the
     flow without finishing puts the saved theme back, rather than leaving a
     half-committed choice in the cookie. */
  useEffect(
    () => () => {
      if (!didCommit.current && didPreview.current) setScheme(initialPrefs.theme)
    },
    [setScheme, initialPrefs.theme],
  )

  // A plain generic function rather than a `useCallback`: hoisting the generic
  // into a callback erases it, letting a slide write the wrong pref type.
  function updatePref<K extends keyof OnboardingPrefs>(key: K, value: OnboardingPrefs[K]) {
    setPrefs((prev) => ({ ...prev, [key]: value }))
  }

  const goTo = useCallback((index: number) => {
    setCurrentSlide(clamp(index))
  }, [])

  // Swiping is the mobile affordance; arrow keys stand in for it on the web, and
  // are ignored while a field is being typed into.
  useEffect(() => {
    function handleKeyDown(event: KeyboardEvent) {
      if (event.defaultPrevented || event.repeat || event.metaKey || event.ctrlKey || event.altKey) return
      if (isSavingUsername || isFinishing) return

      const target = event.target as HTMLElement | null
      const isTyping =
        !!target &&
        (target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.tagName === "SELECT" ||
          target.isContentEditable)

      if (isTyping) return

      if (event.key === "ArrowRight") {
        if (currentSlide === SLIDE.username) {
          usernameFormRef.current?.requestSubmit()
        } else {
          goTo(currentSlide + 1)
        }
      } else if (event.key === "ArrowLeft") {
        goTo(currentSlide - 1)
      }
    }

    window.addEventListener("keydown", handleKeyDown)
    return () => window.removeEventListener("keydown", handleKeyDown)
  }, [currentSlide, goTo, isFinishing, isSavingUsername])

  async function patch(url: string, body: unknown, fallback: string): Promise<string | null> {
    try {
      const response = await fetch(url, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      })

      const payload = (await response.json().catch(() => null)) as
        | { error?: string }
        | null

      if (!response.ok) return payload?.error ?? fallback
      return null
    } catch {
      return fallback
    }
  }

  async function handleSaveUsername(next: string): Promise<string | null> {
    setIsSavingUsername(true)
    const err = await patch("/api/user", { username: next }, "Failed to update username.")
    setIsSavingUsername(false)
    if (!err) setSavedUsername(next)
    return err
  }

  async function handleFinish() {
    if (isFinishing || isSavingUsername) return
    if (!hasUsername) {
      goTo(SLIDE.username)
      return
    }

    setFinishError(null)
    setIsFinishing(true)
    const err = await patch("/api/preferences", { ...prefs, onBoarded: true }, "Failed to save preferences.")
    if (err) {
      setIsFinishing(false)
      setFinishError(err)
      goTo(SLIDE.review)
      return
    }

    didCommit.current = true
    router.replace(destination)
  }

  const canSkip = !SKIP_DISABLED_ON.includes(currentSlide)

  return (
    <div
      className="flex flex-col bg-page"
      style={{
        ...vars,
        // Claims the viewport below the shell header. A definite height lets the
        // column hand its free space to the slide; `dvh` tracks the mobile URL bar.
        height: "calc(100dvh - var(--shell-header-h))",
      }}
    >
      <ProgressHeader
        step={currentSlide + 1}
        total={TOTAL_SLIDES}
        onSkip={canSkip && !isFinishing ? handleFinish : undefined}
      />

      {/* Keyed on the slide index so each step replays the fade the mobile stack
          plays on push, instead of the previous slide being patched in place. */}
      <div key={currentSlide} className="ob-slide-in flex min-h-0 flex-1 flex-col">
        {currentSlide === SLIDE.welcome ? (
          <WelcomeSlide name={userName} onNext={() => goTo(SLIDE.username)} />
        ) : null}

        {currentSlide === SLIDE.username ? (
          <UsernameSlide
            formRef={usernameFormRef}
            username={username}
            onChange={setUsername}
            onSave={handleSaveUsername}
            onNext={() => goTo(SLIDE.unitsSystem)}
            isSaving={isSavingUsername}
          />
        ) : null}

        {currentSlide === SLIDE.unitsSystem ? (
          <UnitsSystemSlide
            prefs={prefs}
            onChange={updatePref}
            onNext={() => goTo(SLIDE.unitsDetail)}
          />
        ) : null}

        {currentSlide === SLIDE.unitsDetail ? (
          <UnitsDetailSlide
            prefs={prefs}
            onChange={updatePref}
            onNext={() => goTo(SLIDE.appearance)}
          />
        ) : null}

        {currentSlide === SLIDE.appearance ? (
          <AppearanceSlide
            prefs={prefs}
            onChange={(key, value) => {
              updatePref(key, value)
              // Repaint immediately so the choice is seen, not described. The nav
              // repaints with it, being the same provider.
              if (key === "theme") {
                didPreview.current = true
                setScheme(value as ThemeScheme)
              }
            }}
            onNext={() => goTo(SLIDE.review)}
          />
        ) : null}

        {currentSlide === SLIDE.review ? (
          <ReviewSlide
            prefs={prefs}
            username={username}
            hasUsername={hasUsername}
            onEdit={goTo}
            onFinish={handleFinish}
            isSaving={isFinishing}
            error={finishError}
          />
        ) : null}
      </div>

      {/* Replaces the mobile home-indicator spacer. */}
      <div className="h-5 shrink-0 sm:h-6" aria-hidden />
    </div>
  )
}
