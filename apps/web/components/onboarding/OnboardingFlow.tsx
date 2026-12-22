"use client"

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
import { resolveOnboarding, type Step, type UnitChoice } from "./steps"

type Props = {
  destination: string
  userName: string
  userImage?: string | null
  initialPrefs: OnboardingPrefs
}

export default function OnboardingFlow({ destination, userName, userImage, initialPrefs }: Props) {
  const router = useRouter()
  const { scheme, setScheme } = useTheme()

  const [currentSlide, setCurrentSlide] = useState<Step>("welcome")
  const [units, setUnits] = useState<UnitChoice>(initialPrefs.distanceUnit)
  const [draft, setDraft] = useState<OnboardingPrefs>(initialPrefs)
  const { steps, prefs } = resolveOnboarding(units, draft)
  const index = steps.indexOf(currentSlide)
  const previous = steps[index - 1]
  const next = steps[index + 1]
  const [username, setUsername] = useState("")
  const [savedUsername, setSavedUsername] = useState("")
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
    setDraft((prev) => ({ ...prev, [key]: value }))
  }

  const goTo = useCallback((step: Step) => {
    setFinishError(null)
    setCurrentSlide(step)
  }, [])

  // Leave arrow keys to text fields and native radio groups when focused.
  useEffect(() => {
    function handleKeyDown(event: KeyboardEvent) {
      if (event.defaultPrevented || event.repeat || event.metaKey || event.ctrlKey || event.altKey) return
      if (isSavingUsername || isFinishing) return
      const target = event.target as HTMLElement | null
      if (target?.matches("input, textarea, select") || target?.isContentEditable) return

      if (event.key === "ArrowRight" && next) {
        if (currentSlide === "username") usernameFormRef.current?.requestSubmit()
        else goTo(next)
      } else if (event.key === "ArrowLeft" && previous) {
        goTo(previous)
      }
    }

    window.addEventListener("keydown", handleKeyDown)
    return () => window.removeEventListener("keydown", handleKeyDown)
  }, [currentSlide, goTo, previous, next, isFinishing, isSavingUsername])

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
      goTo("username")
      return
    }

    setFinishError(null)
    setIsFinishing(true)
    const err = await patch("/api/preferences", { ...prefs, onBoarded: true }, "Failed to save preferences.")
    if (err) {
      setIsFinishing(false)
      setFinishError(err)
      return
    }

    didCommit.current = true
    router.replace(destination)
  }

  function goBack() {
    if (previous) goTo(previous)
  }

  function goNext() {
    if (next) goTo(next)
  }

  return (
    <main className="bg-page font-(family-name:--font-geist-sans) text-ink motion-safe:transition-colors">
      <div className="mx-auto flex h-[calc(100dvh-var(--shell-header-h))] w-full max-w-xl flex-col px-4 pb-4 sm:px-5 sm:pb-6">
        <ProgressHeader step={index + 1} total={steps.length} />
        <div key={currentSlide} className="flex min-h-0 flex-1 flex-col">
          {currentSlide === "welcome" && <WelcomeSlide name={userName} onNext={goNext} />}
          {currentSlide === "username" && (
            <UsernameSlide
              name={userName}
              image={userImage}
              formRef={usernameFormRef}
              username={username}
              onChange={setUsername}
              onSave={handleSaveUsername}
              onBack={goBack}
              onNext={goNext}
              isSaving={isSavingUsername}
            />
          )}
          {currentSlide === "units" && (
            <UnitsSystemSlide choice={units} onChange={setUnits} onBack={goBack} onNext={goNext} />
          )}
          {currentSlide === "details" && (
            <UnitsDetailSlide prefs={prefs} onChange={updatePref} onBack={goBack} onNext={goNext} />
          )}
          {currentSlide === "appearance" && (
            <AppearanceSlide
              prefs={prefs}
              onThemeChange={(value) => {
                updatePref("theme", value)
                didPreview.current = true
                setScheme(value)
              }}
              onTimeChange={(value) => updatePref("timeFormat", value)}
              onBack={goBack}
              onNext={goNext}
            />
          )}
          {currentSlide === "review" && (
            <ReviewSlide
              prefs={prefs}
              units={units}
              username={username}
              onEdit={goTo}
              onBack={goBack}
              onFinish={handleFinish}
              isSaving={isFinishing}
              error={finishError}
            />
          )}
        </div>
      </div>
    </main>
  )
}
