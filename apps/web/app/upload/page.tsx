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
    <div className="max-w-6xl mx-auto px-4 sm:px-6 flex flex-col md:flex-row gap-8 items-start">
      <div
        className="w-full md:w-56 shrink-0"
        /* Clears the sticky header plus a gap, via the shared variable. */
        style={{ position: "sticky", top: "calc(var(--shell-header-h) + 1rem)" }}
      >
        <UploadNav mode={mode} onSelect={setMode} />
      </div>
      <main className="flex-1 w-full min-w-0 rounded-2xl border border-line bg-surface p-6 md:p-8">
        {/* Both forms stay mounted, hidden rather than unmounted, so a draft
            survives a switch between the two. */}
        <div hidden={mode !== "manual"}>
          <ManualForm />
        </div>
        <div hidden={mode !== "file"}>
          <GpxFileForm />
        </div>
      </main>
    </div>
  )
}
