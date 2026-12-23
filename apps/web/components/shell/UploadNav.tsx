"use client"

import { FileUp, PenSquare } from "lucide-react"
import { FOCUS } from "@/components/shell/nav-primitives"

export type UploadMode = "manual" | "file"

const MODES = [
  { id: "manual", name: "Manual entry", icon: PenSquare },
  { id: "file", name: "GPX file", icon: FileUp },
] as const

/** Only the selection marker moves. The two labels keep the same weight and width. */
export default function UploadNav({
  mode,
  onSelect,
}: {
  mode: UploadMode
  onSelect: (mode: UploadMode) => void
}) {
  return (
    <nav
      aria-label="Upload activity"
      className="w-full rounded-full border border-line bg-surface-muted p-1 sm:w-80"
    >
      <div className="relative">
        <span
          aria-hidden
          className={`absolute inset-y-0 left-0 w-1/2 rounded-full bg-surface shadow-card motion-safe:transition-transform motion-safe:duration-250 motion-safe:ease-out ${mode === "file" ? "translate-x-full" : ""}`}
        />
        <ul className="relative grid grid-cols-2">
          {MODES.map((item) => {
            const Icon = item.icon
            const isActive = mode === item.id

            return (
              <li key={item.id}>
                <button
                  type="button"
                  onClick={() => onSelect(item.id)}
                  aria-current={isActive ? "true" : undefined}
                  className={`flex w-full cursor-pointer items-center justify-center gap-1.5 rounded-full px-1 py-2.5 text-base font-semibold sm:px-2 motion-safe:transition-colors ${FOCUS} ${
                    isActive
                      ? "text-accent-text"
                      : "text-ink-secondary hover:bg-track-hover hover:text-ink"
                  }`}
                >
                  <Icon size={18} className="hidden min-[360px]:block" aria-hidden />
                  {item.name}
                </button>
              </li>
            )
          })}
        </ul>
      </div>
    </nav>
  )
}
