"use client"

import { useEffect, useRef, useState } from "react"
import { useRouter } from "next/navigation"
import { AlertCircle, CheckCircle2, Loader2 } from "lucide-react"
import type { GpxActivityInput, ManualActivityInput } from "@repo/validation"
import { ACCOUNT_CHANGED, PAGE_ACCOUNT } from "@/lib/page-account"
import { FOCUS } from "@/components/shell/nav-primitives"
import { formatUploadError } from "@repo/validation/upload"

type Submission =
  | { source: "manual"; data: ManualActivityInput }
  | { source: "gpx"; data: Omit<GpxActivityInput, "type" | "xmlContent">; file: File }

type Status = "idle" | "pending" | "saved"

export function useSubmission(accountId: string) {
  const router = useRouter()
  const locked = useRef(false)
  const [status, setStatus] = useState<Status>("idle")
  const [error, setError] = useState("")

  async function submit(activity: Submission) {
    if (locked.current) return
    locked.current = true
    setStatus("pending")
    setError("")

    try {
      const data = activity.source === "gpx"
        ? { ...activity.data, xmlContent: await activity.file.text() }
        : activity.data
      const response = await fetch("/api/activities", {
        method: "POST",
        headers: { "Content-Type": "application/json", [PAGE_ACCOUNT]: accountId },
        body: JSON.stringify({ source: activity.source, data }),
      })
      if (response.ok) {
        setStatus("saved")
        router.replace("/dashboard")
        return
      }

      const fallback = "We couldn’t save your activity. Try again in a moment."
      if (response.status === 401) setError("Sign in again to save your activity.")
      else if (response.status === 403) setError(ACCOUNT_CHANGED)
      else if (response.status === 413) setError("This upload is too large. Choose a smaller GPX file.")
      else if (response.status === 400) setError(formatUploadError(await response.json().catch(() => null), fallback))
      else setError(fallback)
    } catch (error) {
      setError(error instanceof DOMException
        ? "We couldn’t read that file. Choose it again and retry."
        : "We couldn’t connect. Check your internet connection and try again.")
    }
    locked.current = false
    setStatus("idle")
  }

  return { submit, status, error, setError }
}

// The API doesn't report progress. Keep long-running uploads in a single busy button.
const MESSAGES = ["Uploading GPX…", "Processing your track…", "Preparing your activity…"]

export function SubmitAction({ status, error, gpx = false }: {
  status: Status
  error: string
  gpx?: boolean
}) {
  const [index, setIndex] = useState(0)
  const notice = useRef<HTMLParagraphElement>(null)
  useEffect(() => {
    if (error) notice.current?.scrollIntoView({ block: "nearest" })
  }, [error])
  useEffect(() => {
    if (!gpx || status !== "pending") return
    setIndex(0)
    const id = window.setInterval(() => setIndex(i => (i + 1) % MESSAGES.length), 3500)
    return () => window.clearInterval(id)
  }, [gpx, status])

  const label = status === "saved" ? "Activity saved"
    : status === "pending" ? (gpx ? MESSAGES[index] : "Saving…")
    : gpx ? "Upload activity" : "Save activity"

  return (
    <div className="mt-5 flex flex-col gap-3 border-t border-line pt-4">
      {error && (
        <p ref={notice} role="alert" className="upload-status-in flex items-start gap-2 rounded-lg bg-danger-soft px-3 py-2.5 text-base font-medium text-danger-text">
          <AlertCircle aria-hidden size={20} className="mt-0.5 shrink-0" />
          <span className="whitespace-pre-line wrap-anywhere">{error}</span>
        </p>
      )}
      <button
        type="submit"
        disabled={status !== "idle"}
        className={`flex min-h-12 cursor-pointer items-center justify-center gap-2 rounded-xl bg-accent px-4 py-2 text-lg font-semibold text-on-accent enabled:hover:bg-accent-hover enabled:active:bg-accent-pressed disabled:cursor-wait motion-safe:transition motion-safe:enabled:active:scale-[0.99] ${FOCUS}`}
      >
        {status === "pending" && <Loader2 size={20} aria-hidden className="motion-safe:animate-spin" />}
        {status === "saved" && <CheckCircle2 size={20} aria-hidden />}
        <span aria-live="polite"><span key={label} className="upload-status-in block">{label}</span></span>
      </button>
    </div>
  )
}
