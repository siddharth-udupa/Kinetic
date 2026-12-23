"use client"

import { Suspense } from "react"
import { useSearchParams } from "next/navigation"
import UploadNav, { type UploadMode } from "@/components/shell/UploadNav"
import GpxFileForm from "@/components/upload/GpxFileForm"
import ManualForm from "@/components/upload/ManualForm"

/** `UploadScreen` reads the `mode` param through `useSearchParams`, which needs a
 *  Suspense boundary above it. */
export default function UploadPage() {
  return (
    <Suspense
      fallback={
        <div className="flex flex-1 items-center justify-center">
          <span className="text-sm font-medium text-ink-disabled">Loading…</span>
        </div>
      }
    >
      <UploadScreen />
    </Suspense>
  )
}

function UploadScreen() {
  const params = useSearchParams()
  const mode: UploadMode = params.get("mode") === "file" ? "file" : "manual"

  function selectMode(next: UploadMode) {
    const url = new URL(window.location.href)
    url.searchParams.set("mode", next)
    window.history.replaceState(null, "", url)
  }

  return (
    <main className="upload-screen mx-auto w-full max-w-3xl px-3 font-(family-name:--font-geist-sans) text-ink sm:px-5">
      <header className="mb-3 flex flex-wrap items-center justify-between gap-2 sm:mb-5 sm:gap-3">
        <h1 className="text-4xl font-bold tracking-[-0.055em] sm:text-5xl">Log activity</h1>
        <UploadNav mode={mode} onSelect={selectMode} />
      </header>
      <section className="rounded-2xl border border-line bg-surface p-4 sm:p-6">
        {/* Both forms stay mounted, hidden rather than unmounted, so a draft
            survives a switch between the two. */}
        <div className="upload-status-in" hidden={mode !== "manual"}>
          <ManualForm />
        </div>
        <div className="upload-status-in" hidden={mode !== "file"}>
          <GpxFileForm />
        </div>
      </section>
    </main>
  )
}
