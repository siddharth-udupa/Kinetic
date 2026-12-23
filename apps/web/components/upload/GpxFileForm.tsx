"use client"

import { useRef, useState, type SubmitEvent } from "react"
import { FileCheck2, UploadCloud, X } from "lucide-react"
import { FOCUS } from "@/components/shell/nav-primitives"
import { MAX_TITLE_LENGTH } from "@/lib/normalization/shared"
import { DescriptionField, highlightField, TitleField } from "./FormFields"
import { SubmitAction, useSubmission } from "./Submission"

function fileSize(bytes: number) {
  if (bytes < 1024) return `${bytes} bytes`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`
}

export default function GpxFileForm({ accountId }: { accountId: string }) {
  const [title, setTitle] = useState("")
  const [file, setFile] = useState<File | null>(null)
  const [fileError, setFileError] = useState("")
  const input = useRef<HTMLInputElement>(null)
  const { submit, status, error, setError } = useSubmission(accountId)
  const defaultTitle = file?.name.replace(/\.gpx$/i, "").trim().slice(0, MAX_TITLE_LENGTH) || "GPX activity"

  function selectFile(next: File | null) {
    setError("")
    let message = ""
    if (next && !/\.gpx$/i.test(next.name)) message = "Choose a file ending in .gpx."
    else if (next && !next.size) message = "This file is empty. Choose another GPX file."
    else if (next && next.size > 10_000_000) message = "Choose a GPX file of 10 MB or less."
    setFileError(message)
    setFile(message ? null : next)
    if ((!next || message) && input.current) input.current.value = ""
  }

  function upload(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!file) {
      if (!fileError) setFileError("Choose a GPX file to upload.")
      if (input.current) highlightField(input.current)
      return
    }
    submit({
      source: "gpx",
      file,
      data: {
        title: title.trim() || defaultTitle,
        description: String(new FormData(event.currentTarget).get("description") ?? "").trim() || null,
      },
    })
  }

  return (
    <form onSubmit={upload} onChange={() => setError("")} noValidate>
      <fieldset disabled={status !== "idle"} className="grid min-w-0 gap-4 sm:grid-cols-[2fr_3fr] sm:gap-6">
        <div className="flex min-w-0 flex-col gap-2">
          <div
            data-field-border
            className={`group relative flex min-h-24 flex-1 flex-col items-center justify-center gap-2 rounded-xl border-2 border-dashed bg-surface-muted p-3 text-center sm:p-4 hover:border-accent hover:bg-accent-soft has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-accent motion-safe:transition-colors ${fileError ? "border-danger" : "border-line-strong"}`}
          >
            <input
              ref={input}
              type="file"
              id="gpx-upload"
              accept=".gpx"
              required
              aria-label={file ? "Replace GPX file" : "Choose GPX file"}
              aria-invalid={!!fileError}
              aria-describedby={fileError ? "gpx-error" : undefined}
              className="absolute inset-0 size-full cursor-pointer opacity-0 disabled:cursor-wait"
              onChange={event => selectFile(event.target.files?.[0] ?? null)}
            />
            {file ? (
              <div className="pointer-events-none upload-status-in min-w-0 max-w-full px-6 sm:px-0">
                <FileCheck2 className="mx-auto mb-2 hidden text-success-text sm:block" size={32} aria-hidden />
                <p className="truncate text-lg font-semibold">{file.name}</p>
                <p className="text-base text-ink-secondary">{fileSize(file.size)}</p>
                <p className="font-semibold text-accent-text sm:mt-2">Replace file</p>
              </div>
            ) : (
              <div className="pointer-events-none upload-status-in flex items-center gap-3 sm:block">
                <UploadCloud className="mx-auto text-accent sm:mb-2 motion-safe:transition-transform motion-safe:group-hover:-translate-y-1" size={36} aria-hidden />
                <div>
                  <p className="text-lg font-bold tracking-tight sm:text-xl">Choose a GPX file</p>
                  <p className="text-base text-ink-secondary sm:mt-1">Up to 10 MB</p>
                </div>
              </div>
            )}
            {file && (
              <button
                type="button"
                aria-label="Remove file"
                onClick={() => {
                  selectFile(null)
                  input.current?.focus()
                }}
                className={`absolute top-1 right-1 cursor-pointer rounded-full p-2 text-ink-secondary hover:bg-surface hover:text-danger-text motion-safe:transition-colors ${FOCUS}`}
              >
                <X size={20} aria-hidden />
              </button>
            )}
          </div>
          {fileError && <p id="gpx-error" role="alert" className="text-danger-text">{fileError}</p>}
        </div>
        <div className="min-w-0 space-y-3">
          <TitleField id="gpx-title" value={title} onChange={setTitle} fallback={file ? defaultTitle : "Defaults to file name"} />
          <DescriptionField id="gpx-description" />
        </div>
      </fieldset>
      <SubmitAction status={status} error={error} gpx />
    </form>
  )
}
