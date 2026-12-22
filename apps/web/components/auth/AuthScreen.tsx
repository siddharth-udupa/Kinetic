"use client"

import type { InputHTMLAttributes, ReactNode } from "react"
import { useRef, useState } from "react"
import { useRouter, useSearchParams } from "next/navigation"
import { signIn, signUp } from "@/lib/auth-client"
import { getAuthDestination } from "@/lib/auth-destination"
import { ICONS, type IconName } from "@/components/onboarding/icons"
import { Banner, PrimaryButton } from "@/components/onboarding/primitives"
import styles from "./AuthScreen.module.css"
import TrackBend from "@/components/TrackBend"

const MODES = ["signin", "signup"] as const
type Mode = (typeof MODES)[number]

const MIN_PASSWORD_LENGTH = 8

/** Every user-visible string for a mode, so a tab is a different screen. */
const COPY: Record<
  Mode,
  {
    title: string
    subtitle: string
    google: string
    divider: string
    cta: string
    trust: string
  }
> = {
  signin: {
    title: "Welcome back",
    subtitle: "Sign in to see your training history and plan your next loop.",
    google: "Continue with Google",
    divider: "or continue with email",
    cta: "Sign in",
    trust: "Your session stays on this device until you sign out.",
  },
  signup: {
    title: "Create your account",
    subtitle: "Choose your units and set up your profile after signing up.",
    google: "Sign up with Google",
    divider: "or sign up with email",
    cta: "Create account",
    trust: "We only use your email to sign you in. Nothing else.",
  },
}

const EyeIcon = ICONS["eye-outline"]
const EyeOffIcon = ICONS["eye-off-outline"]

/** Google's mark, inline — four paths so the brand colours survive theming. */
function GoogleMark() {
  return (
    <svg className="h-5 w-5 shrink-0" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg" aria-hidden>
      <path
        fill="#4285F4"
        d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
      />
      <path
        fill="#34A853"
        d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
      />
      <path
        fill="#FBBC05"
        d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.06H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.94l2.85-2.22.81-.63z"
      />
      <path
        fill="#EA4335"
        d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.06l3.66 2.84c.87-2.6 3.3-4.52 6.16-4.52z"
      />
    </svg>
  )
}

type FieldProps = InputHTMLAttributes<HTMLInputElement> & {
  id: string
  label: string
  icon: IconName
  /** Rendered inside the control, on the trailing edge — a reveal toggle. */
  trailing?: ReactNode
}

/** Labelled field with a leading glyph and an optional trailing control. */
function Field({ id, label, icon, trailing, ...inputProps }: FieldProps) {
  const Icon = ICONS[icon]

  return (
    <div>
      <label htmlFor={id} className="sr-only">
        {label}
      </label>

      <div className="group relative flex items-center overflow-hidden rounded-xl border border-line bg-surface transition-[border-color,box-shadow] duration-200 focus-within:border-accent focus-within:ring-3 focus-within:ring-focus-ring motion-reduce:transition-none">
        <Icon
          size={18}
          strokeWidth={2}
          className="pointer-events-none ml-4 shrink-0 text-ink-muted transition-colors group-focus-within:text-accent"
          aria-hidden
        />

        <input
          id={id}
          aria-label={label}
          className={`${styles.field} h-14 min-w-0 flex-1 bg-transparent px-3 text-[16px] font-medium text-ink caret-accent outline-none placeholder:font-normal placeholder:text-ink-muted`}
          {...inputProps}
        />

        {trailing ? <div className="shrink-0 pr-2">{trailing}</div> : null}
      </div>
    </div>
  )
}

export default function AuthScreen() {
  const router = useRouter()
  const searchParams = useSearchParams()
  const destination = getAuthDestination(searchParams.get("callbackUrl"))
  const onboardingUrl = `/onboarding?${new URLSearchParams({ callbackUrl: destination })}`


  const [mode, setMode] = useState<Mode>("signin")
  const [name, setName] = useState("")
  const [email, setEmail] = useState("")
  const [password, setPassword] = useState("")
  const [showPassword, setShowPassword] = useState(false)
  const [error, setError] = useState<string | null>(null)
  /** Which request is in flight, so the two buttons disable independently. */
  const [pending, setPending] = useState<"form" | "google" | null>(null)

  // The action sits in the footer, outside the form, so it cannot be a
  // submit button. `requestSubmit` keeps Enter and the button on one path.
  const formRef = useRef<HTMLFormElement>(null)

  const copy = COPY[mode]
  const isSignup = mode === "signup"

  const emailOk = email.trim().length > 0
  const passwordOk = password.length >= MIN_PASSWORD_LENGTH
  const nameOk = name.trim().length > 0
  const isComplete = emailOk && passwordOk && (!isSignup || nameOk)

  function changeMode(next: Mode) {
    if (next === mode) return
    setMode(next)
    // An error belongs to the attempt that produced it; carrying one across the
    // tab switch says the email the user just cleared was rejected.
    setError(null)
    setPending(null)
  }

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (pending || !isComplete) return

    setError(null)
    setPending("form")

    try {
      const result = isSignup
        ? await signUp.email({ name: name.trim(), email: email.trim(), password })
        : await signIn.email({ email: email.trim(), password })

      if (result.error) {
        setError(result.error.message ?? (isSignup ? "Could not create your account." : "Could not sign you in."))
        return
      }

      router.replace(onboardingUrl)
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong. Please try again.")
    } finally {
      setPending(null)
    }
  }

  async function handleGoogle() {
    if (pending) return

    setError(null)
    setPending("google")

    try {
      const { error: oauthError } = await signIn.social({
        provider: "google",
        callbackURL: onboardingUrl,
      })
      // No error means the browser is already navigating to Google, so the button
      // stays busy instead of flashing back to idle.
      if (oauthError) setError(oauthError.message ?? "Google sign-in failed.")
    } catch (err) {
      setError(err instanceof Error ? err.message : "Google sign-in failed.")
    } finally {
      setPending((current) => (current === "google" ? null : current))
    }
  }

  const LockIcon = ICONS["lock-closed-outline"]

  return (
    <main className="mx-auto grid w-full max-w-7xl flex-1 items-center gap-10 px-5 py-8 font-(family-name:--font-geist-sans) lg:grid-cols-2 lg:px-10">
      <div className="relative hidden self-stretch overflow-hidden rounded-3xl lg:block">
        <TrackBend />
      </div>
      <div className="mx-auto w-full max-w-md">
        <form
          ref={formRef}
          onSubmit={handleSubmit}
          noValidate
          className="w-full"
        >
          <div className="grid">
            {MODES.map((option) => (
              <div
                key={option}
                aria-hidden={mode !== option}
                className={`col-start-1 row-start-1 motion-safe:transition-opacity motion-safe:duration-150 ${mode === option
                  ? "opacity-100 motion-safe:delay-100"
                  : "pointer-events-none opacity-0"
                }`}
              >
                <h1 className="text-4xl font-bold tracking-[-0.055em] text-ink sm:text-5xl">
                  {COPY[option].title}
                </h1>
                <p className="mt-3 max-w-sm text-[15px] leading-6 text-pretty text-ink-secondary">
                  {COPY[option].subtitle}
                </p>
              </div>
            ))}
          </div>

          <fieldset className="mt-7 rounded-xl border border-line bg-surface p-1">
            <legend className="sr-only">Account access</legend>
            <div className="relative grid grid-cols-2">
              <div
                aria-hidden
                className={`pointer-events-none absolute inset-y-0 left-0 w-1/2 rounded-lg border border-accent/30 bg-accent-soft motion-safe:transition-transform motion-safe:duration-300 motion-safe:ease-out ${isSignup ? "translate-x-full" : ""}`}
              />
              {MODES.map((option) => (
                <label
                  key={option}
                  className={`relative flex h-10 cursor-pointer items-center justify-center rounded-lg text-sm font-semibold motion-safe:transition-colors motion-safe:duration-200 has-focus-visible:outline-2 has-focus-visible:outline-accent ${mode === option
                    ? "text-accent-text"
                    : "text-ink-secondary hover:bg-surface-muted hover:text-ink"
                  }`}
                >
                  <input
                    type="radio"
                    name="auth-mode"
                    value={option}
                    checked={mode === option}
                    onChange={() => changeMode(option)}
                    className="sr-only"
                  />
                  {option === "signin" ? "Sign in" : "Sign up"}
                </label>
              ))}
            </div>
          </fieldset>

          <button
            type="button"
            onClick={handleGoogle}
            disabled={pending !== null}
            aria-busy={pending === "google" || undefined}
            aria-label={copy.google}
            className="mt-3 flex h-14 w-full cursor-pointer items-center justify-center gap-2.5 rounded-2xl border border-line bg-surface text-[15px] font-semibold text-ink motion-safe:transition-colors motion-safe:duration-200 enabled:hover:border-line-strong enabled:hover:bg-surface-hover active:opacity-70 disabled:cursor-not-allowed disabled:opacity-60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
          >
            <GoogleMark />
            <span key={mode} className={styles.fade}>{copy.google}</span>
          </button>

          <div className="mt-6 mb-5 flex w-full items-center gap-3">
            <div className="h-px flex-1 bg-line" />
            <span key={mode} className={`${styles.fade} text-[13px] text-ink-muted`}>{copy.divider}</span>
            <div className="h-px flex-1 bg-line" />
          </div>

          <div className={styles.reveal} inert={!isSignup}>
            <div className="-mx-1 min-h-0 overflow-hidden px-1">
              <div className="pt-1 pb-3.5">
                <Field
                  id="name"
                  disabled={!isSignup}
                  label="Name"
                  icon="person-outline"
                  autoComplete="name"
                  autoCapitalize="words"
                  placeholder="Your name"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                />
              </div>
            </div>
          </div>

          <div className="flex w-full flex-col gap-3.5">
            <Field
              id="email"
              label="Email"
              icon="mail-outline"
              type="email"
              inputMode="email"
              autoComplete="email"
              placeholder="you@example.com"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />

            <Field
              id="password"
              label="Password"
              icon="lock-closed-outline"
              type={showPassword ? "text" : "password"}
              autoComplete={isSignup ? "new-password" : "current-password"}
              placeholder={isSignup ? "At least 8 characters" : "Your password"}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              trailing={
                <button
                  type="button"
                  onClick={() => setShowPassword((value) => !value)}
                  aria-label={showPassword ? "Hide password" : "Show password"}
                  aria-pressed={showPassword}
                  className="flex h-10 w-10 cursor-pointer items-center justify-center rounded-lg text-ink-muted transition hover:bg-surface-muted focus-visible:outline-2 focus-visible:outline-accent"
                >
                  {showPassword ? (
                    <EyeOffIcon size={19} strokeWidth={2} aria-hidden />
                  ) : (
                    <EyeIcon size={19} strokeWidth={2} aria-hidden />
                  )}
                </button>
              }
            />

            {/* The reason the button is still disabled. */}
            <div className="flex items-center justify-between px-1">
              <div className={styles.reveal} inert={!isSignup}>
                <span className="min-h-0 overflow-hidden text-[13px] text-ink-muted">
                  Minimum {MIN_PASSWORD_LENGTH} characters
                </span>
              </div>
              {password.length > 0 && !passwordOk ? (
                <span className="text-[13px] text-danger">
                  {MIN_PASSWORD_LENGTH - password.length} more
                </span>
              ) : null}
            </div>

            {error ? (
              <div role="alert">
                <Banner tone="danger" icon="alert-circle-outline">
                  {error}
                </Banner>
              </div>
            ) : null}
          </div>
        </form>
        <div className="mt-5">
          <PrimaryButton
            label={copy.cta}
            icon="arrow-forward"
            disabled={!isComplete}
            loading={pending === "form"}
            onPress={() => formRef.current?.requestSubmit()}
          />

          <div key={mode} className={`${styles.fade} mt-3 flex items-start justify-center gap-1.5 pb-2`}>
            <LockIcon size={13} strokeWidth={2} className="mt-px shrink-0 text-ink-muted" aria-hidden />
            <p className="text-[12px] leading-4 text-center text-ink-muted">{copy.trust}</p>
          </div>
        </div>
      </div>
    </main>
  )
}
