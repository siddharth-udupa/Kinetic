"use client"

import { useEffect, useState, type Ref } from "react"
import { Avatar } from "@/components/shell/nav-primitives"
import { SlideHeading, SlideShell } from "./primitives"

type Props = {
  name: string
  image?: string | null
  formRef: Ref<HTMLFormElement>
  username: string
  onChange: (value: string) => void
  onSave: (username: string) => Promise<string | null>
  onBack: () => void
  onNext: () => void
  isSaving: boolean
}

type Availability = "checking" | "available" | "taken" | "failed"

function validationError(value: string) {
  if (!value) return null
  if (!/^[a-z0-9_]+$/.test(value)) return "Use letters, numbers and underscores only."
  if (value.length < 3) return "Use at least 3 characters."
  return null
}

export default function UsernameSlide({
  name, image, formRef, username, onChange, onSave, onBack, onNext, isSaving,
}: Props) {
  const [status, setStatus] = useState<Availability>("checking")
  const [saveError, setSaveError] = useState<string | null>(null)
  const error = validationError(username)
  const valid = !!username && !error
  const canContinue = valid && status === "available" && !saveError

  // Wait for a pause in typing. A late response must never approve a newer draft.
  useEffect(() => {
    if (!valid || status !== "checking") return
    const controller = new AbortController()
    const { signal } = controller
    const timer = setTimeout(async () => {
      try {
        const response = await fetch(`/api/user?checkUsername=${encodeURIComponent(username)}`, {
          signal, cache: "no-store",
        })
        if (!response.ok) throw new Error()
        const result = await response.json()
        if (typeof result?.available !== "boolean") throw new Error()
        if (!signal.aborted) setStatus(result.available ? "available" : "taken")
      } catch {
        if (!signal.aborted) setStatus("failed")
      }
    }, 350)
    return () => {
      clearTimeout(timer)
      controller.abort()
    }
  }, [username, valid, status])

  async function handleContinue() {
    if (!canContinue || isSaving) return
    const message = await onSave(username)
    if (message) setSaveError(message)
    else onNext()
  }

  const availabilityError = status === "taken"
    ? "That username is taken."
    : status === "failed" ? "Couldn’t check availability." : null
  const issue = saveError ?? error ?? availabilityError

  return (
    <SlideShell onBack={onBack} onNext={handleContinue} loading={isSaving} disabled={!canContinue}>
      <SlideHeading title="Choose a username" />
      <form
        ref={formRef}
        autoComplete="off"
        onSubmit={(event) => {
          event.preventDefault()
          void handleContinue()
        }}
      >
        <label
          className={`flex cursor-text items-center gap-2 rounded-xl border-2 bg-surface px-4 focus-within:ring-4 focus-within:ring-focus-ring motion-safe:transition-[border-color,box-shadow] ${
            issue ? "border-danger" : "border-line-strong focus-within:border-accent"
          }`}
        >
          <span aria-hidden className="text-xl text-ink-secondary">@</span>
          <input
            type="text"
            name="publicHandle"
            aria-label="Public handle"
            aria-describedby="handle-help handle-status"
            aria-invalid={!!error || status === "taken"}
            className="h-14 min-w-0 flex-1 cursor-text bg-transparent text-lg font-medium text-ink caret-accent outline-none placeholder:font-normal placeholder:text-ink-muted"
            placeholder="your_handle"
            value={username}
            readOnly={isSaving}
            onChange={(event) => {
              const next = event.target.value.toLowerCase().replace(/\s/g, "")
              if (next === username) return
              setStatus("checking")
              setSaveError(null)
              onChange(next)
            }}
            // biome-ignore lint/a11y/noAutofocus: entering this step explicitly starts editing the public handle
            autoFocus
            autoCapitalize="none"
            autoComplete="off"
            autoCorrect="off"
            spellCheck={false}
            maxLength={20}
          />
        </label>
        <p id="handle-help" className="mt-3 text-sm text-ink-secondary">
          3–20 characters. Letters, numbers and underscores.
        </p>
        <div id="handle-status" role="status" className="mt-2 min-h-5 text-sm font-medium">
          {issue ? (
            <span className="text-danger-text">{issue}</span>
          ) : valid ? (
            status === "available" ? (
              <span className="text-success-text">Username available</span>
            ) : (
              <span className="text-ink-secondary">Checking availability…</span>
            )
          ) : null}
          {status === "failed" || saveError ? (
            <button
              type="button"
              className="ml-2 cursor-pointer text-ink underline underline-offset-4"
              onClick={() => {
                setSaveError(null)
                setStatus("checking")
              }}
            >
              Check again
            </button>
          ) : null}
        </div>
      </form>

      <div className="mt-6 border-t border-line pt-5">
        <p className="mb-3 text-sm font-medium text-ink-secondary">Profile preview</p>
        <div className="flex items-center gap-3">
          <Avatar name={name} src={image} size={48} />
          <div className="min-w-0">
            {name && <p className="truncate font-semibold text-ink">{name}</p>}
            <p className="wrap-anywhere text-ink-secondary">@{username || "your_handle"}</p>
          </div>
        </div>
      </div>
    </SlideShell>
  )
}
