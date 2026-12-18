"use client"

import { Suspense, useState } from "react"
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
  const paramMode: UploadMode = params.get("mode") === "file" ? "file" : "manual"

  /* The tab is state, so switching is instant, with no navigation and no page
     load. `?mode=` seeds it, which is how the header's "Upload activity" and
     "Add manual entry" actions open the form they name. */
  const [mode, setMode] = useState<UploadMode>(paramMode)
  const [seededFrom, setSeededFrom] = useState<UploadMode>(paramMode)

  /* Landing on a header link while this screen is already open changes the
     param without remounting the page, so reseed the tab when it does. */
  if (paramMode !== seededFrom) {
    setSeededFrom(paramMode)
    setMode(paramMode)
  }

  return (
    <main className="mx-auto w-full max-w-4xl px-4 font-(family-name:--font-geist-sans) text-ink sm:px-8">
      <header className="mb-7 flex flex-wrap items-center justify-between gap-5">
        <h1 className="text-4xl font-bold tracking-[-0.055em] sm:text-5xl">Log activity</h1>
        <UploadNav mode={mode} onSelect={setMode} />
      </header>
      <section className="rounded-2xl border border-line bg-surface p-4 sm:p-8">
        {/* Both forms stay mounted, hidden rather than unmounted, so a draft
            survives a switch between the two. */}
        <div hidden={mode !== "manual"}>
          <ManualForm />
        </div>
        <div hidden={mode !== "file"}>
          <GpxFileForm />
        </div>
      </section>
    </main>
  )
}
