"use client"

import { useState } from "react"
import { useRouter } from "next/navigation"
import { AlertCircle, CheckCircle2, Loader2 } from "lucide-react"
import { ActivityTypes } from "@repo/types"
import { FOCUS } from "@/components/shell/nav-primitives"

const SPORTS: ActivityTypes[] = [
  "run", "ride", "swim", "walk", "hike"
]

/* Field chrome shared by every control on this form, so the manual view reads
   like the rest of the app: one rounded outline, accent on focus-within. */
const FIELD =
  "flex h-11 items-center rounded-xl border border-line bg-surface px-3.5 transition focus-within:border-accent"
const FIELD_INPUT =
  "min-w-0 flex-1 bg-transparent text-sm font-medium text-ink outline-none placeholder:text-ink-muted"
const UNIT_SELECT =
  "h-full cursor-pointer bg-transparent text-sm font-medium text-ink-secondary outline-none"
const SECTION_LABEL = "mb-2.5 text-xs font-semibold tracking-widest text-ink-muted uppercase"
const LABEL = "text-xs font-medium text-ink"

/** Manual entry view of the upload screen. Mounted by `app/upload/page.tsx`. */
export default function ManualForm() {
  const router = useRouter()

  const nowLocal = new Date()
  nowLocal.setMinutes(nowLocal.getMinutes() - nowLocal.getTimezoneOffset())
  const defaultDateTime = nowLocal.toISOString().slice(0, 16)

  const [data, setData] = useState({
    distance: 0,
    duration: { hr: 0, min: 30, sec: 0 },
    elevationGain: 0,
    elevationLoss: 0,
    type: "run" as ActivityTypes,
    startTime: defaultDateTime,
    endTime: "",
    title: "",
    description: "",
  })

  const [metaData, setMetaData] = useState<{
    distanceUnit: "metric" | "imperial"
    elevUnitGain: "meters" | "feet"
    elevUnitLoss: "meters" | "feet"
  }>({
    distanceUnit: "metric",
    elevUnitGain: "meters",
    elevUnitLoss: "meters",
  })

  const [isSubmitting, setIsSubmitting] = useState(false)
  const [feedback, setFeedback] = useState<{
    type: "success" | "error"
    message: string
  } | null>(null)

  const isTitleValid = data.title.trim().length > 0
  const isDistanceValid = typeof data.distance === "number" && data.distance > 0
  const isDurationValid =
    (data.duration.hr || 0) * 3600 + (data.duration.min || 0) * 60 + (data.duration.sec || 0) > 0

  const isFormValid = isTitleValid && isDistanceValid && isDurationValid

  const updateField = (field: string, value: unknown) =>
    setData(prev => ({ ...prev, [field]: value }))

  const updateMetaData = (field: keyof typeof metaData, value: string) =>
    setMetaData(prev => ({ ...prev, [field]: value }))

  const updateDuration = (key: "hr" | "min" | "sec", value: number) =>
    setData(prev => ({ ...prev, duration: { ...prev.duration, [key]: value } }))

  const formatErrorMessage = (resData: any): string => {
    if (!resData) return "An unexpected error occurred while saving."

    if (resData.detailedError) {
      const errs = resData.detailedError
      if (typeof errs === "string") return errs

      if (Array.isArray(errs)) {
        const messages = errs.map((e: any) => {
          const fieldName =
            Array.isArray(e.path) && e.path.length > 0
              ? e.path
                  .map((p: any) => String(p).charAt(0).toUpperCase() + String(p).slice(1))
                  .join(" > ")
              : ""

          let msg = e.message || "Invalid value"
          if (e.code === "too_small") {
            msg = e.minimum ? `must be at least ${e.minimum} character(s)` : "is required"
          } else if (e.code === "too_big") {
            msg = `must be at most ${e.maximum} character(s)`
          } else if (e.code === "invalid_type") {
            msg = "is invalid"
          }

          return fieldName ? `${fieldName} ${msg}` : msg
        })
        return messages.join(". ")
      }
    }

    if (resData.error) {
      if (typeof resData.error === "string") return resData.error
      return "Validation failed on the server."
    }

    return "Failed to save activity."
  }

  const submitHandler = async (e: React.SubmitEvent<HTMLFormElement>) => {
    e.preventDefault()

    if (!isFormValid) {
      setFeedback({
        type: "error",
        message: "Please fill in all required fields (Title, Distance, and Duration)."
      })
      return
    }

    setIsSubmitting(true)
    setFeedback(null)

    try {
      const res = await fetch("/api/activities", {
        method: "POST",
        headers: {
          "Content-Type": "application/json"
        },
        body: JSON.stringify({
          source: "manual",
          data: {
            ...data,
            metaData,
          },
        })
      })

      const resData = await res.json().catch(() => null)

      if (res.ok) {
        setFeedback({
          type: "success",
          message: "Activity saved successfully! Redirecting to dashboard..."
        })
        setTimeout(() => {
          router.push("/dashboard")
        }, 1200)
      } else {
        setFeedback({
          type: "error",
          message: formatErrorMessage(resData)
        })
      }
    } catch (err: any) {
      console.error(err)
      setFeedback({
        type: "error",
        message: "Network error occurred. Please check your connection to the server."
      })
    } finally {
      setIsSubmitting(false)
    }
  }

  return (
    <div className="w-full max-w-4xl">
      <h1 className="text-4xl font-bold text-ink mb-6">Manual Entry</h1>

      {feedback && (
        <div
          className={`mb-6 p-4 rounded-lg flex items-start gap-3 border text-sm font-medium ${
            feedback.type === "success"
              ? "bg-success-soft text-success-text border-success-text"
              : "bg-danger-soft text-danger-text border-danger-text"
          }`}
        >
          {feedback.type === "success" ? (
            <CheckCircle2 className="w-5 h-5 text-success shrink-0 mt-0.5" />
          ) : (
            <AlertCircle className="w-5 h-5 text-danger shrink-0 mt-0.5" />
          )}
          <span>{feedback.message}</span>
        </div>
      )}

      <form onSubmit={submitHandler} autoComplete="off" className="space-y-0">

        <section className="pb-6 border-b border-line">
          <p className={SECTION_LABEL}>Activity</p>

          <fieldset className="mb-5">
            <legend className={`${LABEL} mb-2`}>Sport</legend>
            <div className="grid grid-cols-3 gap-1 rounded-xl bg-surface-muted p-1 sm:max-w-md sm:grid-cols-5">
              {SPORTS.map(sport => (
                <label
                  key={sport}
                  className="flex h-9 cursor-pointer items-center justify-center rounded-lg border border-transparent text-sm font-semibold text-ink-secondary capitalize transition hover:bg-track-hover has-checked:border-raised-border has-checked:bg-raised has-checked:text-accent-text has-checked:shadow-xs has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-accent"
                >
                  <input
                    type="radio"
                    name="manual-sport"
                    value={sport}
                    checked={data.type === sport}
                    onChange={() => updateField("type", sport)}
                    className="sr-only"
                  />
                  {sport}
                </label>
              ))}
            </div>
          </fieldset>

          <div className="grid gap-5 sm:grid-cols-2 sm:max-w-2xl">
            <div className="flex flex-col gap-2">
              <label htmlFor="manual-startTime" className={LABEL}>Start Time</label>
              <div className={FIELD}>
                <input
                  id="manual-startTime"
                  type="datetime-local"
                  value={data.startTime}
                  onChange={e => updateField("startTime", e.target.value)}
                  className={`${FIELD_INPUT} cursor-pointer`}
                />
              </div>
            </div>

            <div className="flex flex-col gap-2">
              <label htmlFor="manual-endTime" className={LABEL}>
                End Time <span className="font-normal text-ink-muted">(optional)</span>
              </label>
              <div className={FIELD}>
                <input
                  id="manual-endTime"
                  type="datetime-local"
                  value={data.endTime}
                  onChange={e => updateField("endTime", e.target.value)}
                  className={`${FIELD_INPUT} cursor-pointer`}
                />
              </div>
            </div>
          </div>
        </section>

        <section className="py-6 border-b border-line">
          <p className={SECTION_LABEL}>Metrics</p>

          <div className="grid gap-5 sm:grid-cols-2 sm:max-w-2xl">
            <div className="flex flex-col gap-2">
              <label htmlFor="manual-distance" className={LABEL}>
                Distance <span className="text-danger-text">*</span>
              </label>
              <div className={FIELD}>
                <input
                  id="manual-distance"
                  type="number"
                  min={0}
                  step="any"
                  placeholder="0"
                  value={data.distance || ""}
                  onChange={e => updateField("distance", parseFloat(e.target.value) || 0)}
                  className={`${FIELD_INPUT} text-right [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none`}
                />
                <span className="mx-2.5 h-5 w-px bg-line" />
                <select
                  aria-label="Distance unit"
                  value={metaData.distanceUnit}
                  onChange={e => updateMetaData("distanceUnit", e.target.value)}
                  className={UNIT_SELECT}
                >
                  <option value="metric">kilometers</option>
                  <option value="imperial">miles</option>
                </select>
              </div>
            </div>

            <div className="flex flex-col gap-2">
              <label htmlFor="manual-duration-hr" className={LABEL}>
                Duration <span className="text-danger-text">*</span>
              </label>
              <div className="flex h-11 items-center rounded-xl border border-line bg-surface px-2 transition focus-within:border-accent">
                <input
                  id="manual-duration-hr"
                  type="number"
                  min={0}
                  value={data.duration.hr}
                  onChange={e => updateDuration("hr", parseInt(e.target.value) || 0)}
                  className="w-9 bg-transparent text-center text-sm font-medium text-ink outline-none [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none"
                />
                <span className="pr-2 text-xs text-ink-muted">hr</span>
                <span className="h-5 w-px bg-line" />
                <input
                  id="manual-duration-min"
                  type="number"
                  min={0}
                  max={59}
                  value={data.duration.min}
                  onChange={e => updateDuration("min", parseInt(e.target.value) || 0)}
                  className="w-9 bg-transparent text-center text-sm font-medium text-ink outline-none [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none"
                />
                <span className="pr-2 text-xs text-ink-muted">min</span>
                <span className="h-5 w-px bg-line" />
                <input
                  id="manual-duration-sec"
                  type="number"
                  min={0}
                  max={59}
                  value={data.duration.sec}
                  onChange={e => updateDuration("sec", parseInt(e.target.value) || 0)}
                  className="w-9 bg-transparent text-center text-sm font-medium text-ink outline-none [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none"
                />
                <span className="pr-2 text-xs text-ink-muted">sec</span>
              </div>
            </div>

            <div className="flex flex-col gap-2">
              <label htmlFor="manual-elevationGain" className={LABEL}>
                Elevation Gain <span className="font-normal text-ink-muted">(optional)</span>
              </label>
              <div className={FIELD}>
                <input
                  id="manual-elevationGain"
                  type="number"
                  min={0}
                  step="any"
                  placeholder="0"
                  value={data.elevationGain || ""}
                  onChange={e => updateField("elevationGain", parseFloat(e.target.value) || 0)}
                  className={`${FIELD_INPUT} text-right [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none`}
                />
                <span className="mx-2.5 h-5 w-px bg-line" />
                <select
                  aria-label="Elevation gain unit"
                  value={metaData.elevUnitGain}
                  onChange={e => updateMetaData("elevUnitGain", e.target.value)}
                  className={UNIT_SELECT}
                >
                  <option value="meters">meters</option>
                  <option value="feet">feet</option>
                </select>
              </div>
            </div>

            <div className="flex flex-col gap-2">
              <label htmlFor="manual-elevationLoss" className={LABEL}>
                Elevation Loss <span className="font-normal text-ink-muted">(optional)</span>
              </label>
              <div className={FIELD}>
                <input
                  id="manual-elevationLoss"
                  type="number"
                  min={0}
                  step="any"
                  placeholder="0"
                  value={data.elevationLoss || ""}
                  onChange={e => updateField("elevationLoss", parseFloat(e.target.value) || 0)}
                  className={`${FIELD_INPUT} text-right [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none`}
                />
                <span className="mx-2.5 h-5 w-px bg-line" />
                <select
                  aria-label="Elevation loss unit"
                  value={metaData.elevUnitLoss}
                  onChange={e => updateMetaData("elevUnitLoss", e.target.value)}
                  className={UNIT_SELECT}
                >
                  <option value="meters">meters</option>
                  <option value="feet">feet</option>
                </select>
              </div>
            </div>
          </div>
        </section>

        <section className="py-6 border-b border-line">
          <p className={SECTION_LABEL}>Details</p>

          <div className="flex flex-col gap-5">
            <div className="flex flex-col gap-2">
              <label htmlFor="manual-title" className={LABEL}>
                Title <span className="text-danger-text">*</span>
              </label>
              <input
                id="manual-title"
                type="text"
                placeholder="e.g. Morning Run"
                value={data.title}
                onChange={e => updateField("title", e.target.value)}
                className="w-full max-w-md h-11 px-3.5 text-sm border border-line rounded-xl bg-surface outline-none transition focus:border-accent text-ink placeholder:text-ink-muted"
              />
            </div>

            <div className="flex flex-col gap-2">
              <label htmlFor="manual-description" className={LABEL}>
                Description <span className="font-normal text-ink-muted">(optional)</span>
              </label>
              <textarea
                id="manual-description"
                placeholder="How'd it go? Share more about your activity..."
                value={data.description}
                onChange={e => updateField("description", e.target.value)}
                rows={5}
                className="w-full max-w-md px-3.5 py-3 text-sm border border-line rounded-xl bg-surface outline-none transition focus:border-accent text-ink placeholder:text-ink-muted resize-y"
              />
            </div>
          </div>
        </section>

        <div className="pt-6 flex flex-wrap items-center gap-4">
          <button
            type="submit"
            disabled={!isFormValid || isSubmitting}
            className={`h-11 px-6 text-sm font-semibold rounded-xl transition-all duration-150 flex items-center gap-2 ${FOCUS} ${
              isFormValid && !isSubmitting
                ? "bg-accent text-on-accent hover:brightness-90 active:scale-[0.97] cursor-pointer shadow-xs"
                : "bg-disabled text-ink-disabled cursor-not-allowed select-none opacity-80"
            }`}
          >
            {isSubmitting ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                <span>Saving...</span>
              </>
            ) : (
              <span>Save Activity</span>
            )}
          </button>

          {!isFormValid && (
            <span className="text-xs text-ink-muted italic">
              Please enter a title, distance, and duration to save.
            </span>
          )}
        </div>
      </form>
    </div>
  )
}
