"use client"

import { useEffect, useRef, useState } from "react"
import { useRouter } from "next/navigation"
import { UploadCloud, FileUp, CheckCircle2, AlertCircle, Loader2, X } from "lucide-react"
import { FOCUS } from "@/components/shell/nav-primitives"

/* The server does not report progress, so these are illustrative. They cycle
   rather than step, because a large GPX can outlast any fixed stage list. */
const UPLOAD_STATUS_MESSAGES = [
  "Reading your GPX file…",
  "Parsing track points and timestamps…",
  "Measuring distance and elevation…",
  "Working out pace, splits and best efforts…",
  "Plotting your route on the map…",
  "Saving your activity…",
]

const UPLOAD_STATUS_INTERVAL_MS = 3500

/** GPX upload view of the upload screen. Mounted by `app/upload/page.tsx`. */
export default function GpxFileForm() {
  const router = useRouter()
  const [data, setData] = useState({
    title: "",
    description: "",
  })
  const [file, setFile] = useState<File | null>(null)
  const [isUploading, setIsUploading] = useState(false)
  const [statusIndex, setStatusIndex] = useState(0)
  const fileInputRef = useRef<HTMLInputElement>(null)
  const [feedback, setFeedback] = useState<{
    type: "success" | "error"
    message: string
  } | null>(null)

  useEffect(() => {
    if (!isUploading) return

    setStatusIndex(0)
    const id = window.setInterval(() => {
      setStatusIndex(prev => (prev + 1) % UPLOAD_STATUS_MESSAGES.length)
    }, UPLOAD_STATUS_INTERVAL_MS)

    return () => window.clearInterval(id)
  }, [isUploading])

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files.length > 0) {
      setFile(e.target.files[0])
      setFeedback(null)
    }
  }

  const removeFile = () => {
    setFile(null)
    setFeedback(null)
    /* Clearing the value lets the same file be chosen again after removing it. */
    if (fileInputRef.current) fileInputRef.current.value = ""
  }

  const updateField = (field: string, value: unknown) =>
    setData(prev => ({ ...prev, [field]: value }))

  const formatErrorMessage = (resData: any): string => {
    if (!resData) return "An unexpected error occurred during upload."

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

    return "Failed to upload GPX activity."
  }

  const handleUpload = async (e: React.SubmitEvent<HTMLFormElement>) => {
    e.preventDefault()

    if (!file) {
      setFeedback({
        type: "error",
        message: "Please select a .gpx file to upload."
      })
      return
    }

    setIsUploading(true)
    setFeedback(null)

    try {
      const xmlContent = await file.text()
      const response = await fetch("/api/activities", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          source: "gpx",
          data: {
            title: data.title || file.name.replace(/\.gpx$/i, ""),
            description: data.description || null,
            xmlContent,
          },
        }),
      })

      const resData = await response.json().catch(() => null)

      if (response.ok) {
        setFeedback({
          type: "success",
          message: "GPX Activity uploaded successfully! Redirecting to dashboard..."
        })
        setFile(null)
        setData({ title: "", description: "" })
        setTimeout(() => {
          router.push("/dashboard")
        }, 1200)
      } else {
        setFeedback({
          type: "error",
          message: formatErrorMessage(resData)
        })
      }
    } catch (error) {
      console.error("Upload error:", error)
      setFeedback({
        type: "error",
        message: "An error occurred during upload. Please check your backend connection."
      })
    } finally {
      setIsUploading(false)
    }
  }

  const formatFileSize = (bytes: number) => {
    if (bytes < 1024) return `${bytes} bytes`
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`
  }

  return (
    <div className="w-full max-w-4xl">
      <h1 className="text-4xl font-bold text-ink mb-6">GPX File Upload</h1>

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

      <form onSubmit={handleUpload} className="space-y-0">

        <div className="pb-6 border-b border-line">
          <p className="text-xs font-medium text-ink mb-2">
            GPX File <span className="text-danger-text">*</span>
          </p>

          <div
            className={`relative border-2 border-dashed rounded-xl p-8 flex flex-col items-center justify-center text-center transition-colors has-[input:focus-visible]:outline-2 has-[input:focus-visible]:outline-offset-2 has-[input:focus-visible]:outline-accent ${
              isUploading
                ? "border-line-strong bg-surface-muted-hover cursor-wait"
                : "border-line-strong bg-surface-muted-hover hover:border-accent hover:bg-accent-soft cursor-pointer"
            }`}
          >
            {/* A full-size label makes the whole panel open the picker, while the
                chip below stays outside it so its remove button is valid markup. */}
            <label
              htmlFor="gpx-upload"
              className={`absolute inset-0 rounded-xl ${
                isUploading ? "pointer-events-none" : "cursor-pointer"
              }`}
            >
              <span className="sr-only">
                {file ? "Choose a different .gpx file" : "Choose a .gpx file to upload"}
              </span>
            </label>

            <div className="pointer-events-none relative z-10 flex flex-col items-center justify-center">
              <UploadCloud className="w-10 h-10 text-accent mb-3" />

              {file ? (
                <>
                  <div className="flex items-center gap-3 bg-surface px-4 py-2 rounded-lg border border-line shadow-xs">
                    <FileUp className="w-5 h-5 text-accent" />
                    <div className="text-left">
                      <p className="text-sm font-semibold text-ink">{file.name}</p>
                      <p className="text-xs text-ink-muted">{formatFileSize(file.size)}</p>
                    </div>
                    <button
                      type="button"
                      onClick={removeFile}
                      className="pointer-events-auto p-1 hover:bg-surface-muted rounded-full text-ink-disabled hover:text-ink-secondary ml-2 cursor-pointer"
                      title="Remove file"
                      aria-label="Remove file"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                  <p className="mt-3 text-xs text-ink-muted">
                    Click anywhere to choose a different file
                  </p>
                </>
              ) : (
                <>
                  <p className="text-sm font-semibold text-ink mb-1">
                    Click to choose a .gpx file
                  </p>
                  <p className="text-xs text-ink-muted">
                    GPS exchange format files exported from Garmin, Wahoo, Apple Watch, or Suunto
                  </p>
                </>
              )}
            </div>

            <input
              ref={fileInputRef}
              type="file"
              id="gpx-upload"
              accept=".gpx"
              onChange={handleFileChange}
              disabled={isUploading}
              className="sr-only"
            />
          </div>
        </div>

        <div className="flex flex-col gap-2 py-6">
          <label htmlFor="gpx-title" className="text-xs font-medium text-ink">
            Title <span className="font-normal text-ink-muted">(optional - defaults to file name)</span>
          </label>
          <input
            id="gpx-title"
            type="text"
            placeholder="Morning Ride"
            value={data.title}
            onChange={e => updateField("title", e.target.value)}
            className="w-full max-w-md h-11 px-3.5 text-sm border border-line rounded-xl bg-surface outline-none transition focus:border-accent text-ink placeholder:text-ink-muted"
          />
        </div>

        <div className="flex flex-col gap-2 pb-6 border-b border-line">
          <label htmlFor="gpx-description" className="text-xs font-medium text-ink">
            Description <span className="font-normal text-ink-muted">(optional)</span>
          </label>
          <textarea
            id="gpx-description"
            placeholder="How'd it go? Share details about your activity..."
            value={data.description}
            onChange={e => updateField("description", e.target.value)}
            rows={5}
            className="w-full max-w-md px-3.5 py-3 text-sm border border-line rounded-xl bg-surface outline-none transition focus:border-accent text-ink placeholder:text-ink-muted resize-y"
          />
        </div>

        <div className="pt-6 flex flex-wrap items-center gap-4">
          <button
            type="submit"
            disabled={!file || isUploading}
            className={`h-11 px-6 text-sm font-semibold rounded-xl transition-all duration-150 flex items-center gap-2 ${FOCUS} ${
              file && !isUploading
                ? "bg-accent text-on-accent hover:brightness-90 active:scale-[0.97] cursor-pointer shadow-xs"
                : "bg-disabled text-ink-disabled cursor-not-allowed select-none opacity-80"
            }`}
          >
            {isUploading ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                <span>Uploading GPX...</span>
              </>
            ) : (
              <span>Upload Activity</span>
            )}
          </button>

          {!file && (
            <span className="text-xs text-ink-muted italic">
              Please select a .gpx file to upload.
            </span>
          )}
        </div>

        {isUploading && (
          <div className="mt-4 flex items-start gap-3 rounded-xl border border-line bg-surface-muted px-4 py-3">
            <Loader2 className="mt-0.5 h-4 w-4 shrink-0 animate-spin text-accent" aria-hidden />
            <div className="min-w-0">
              <p key={statusIndex} className="upload-status-in text-sm font-medium text-ink">
                {UPLOAD_STATUS_MESSAGES[statusIndex]}
              </p>
              <p className="mt-0.5 text-xs text-ink-muted">
                Large files can take a while. Keep this tab open.
              </p>
            </div>
          </div>
        )}

      </form>
    </div>
  )
}
