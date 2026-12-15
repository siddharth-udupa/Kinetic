"use client"

import { FileUp, PenSquare } from "lucide-react"
import { FOCUS } from "@/components/shell/nav-primitives"

export type UploadMode = "manual" | "file"

const MODES = [
  { id: "manual", name: "Manual entry", icon: PenSquare },
  { id: "file", name: "GPX file", icon: FileUp },
] as const

/** Upload flow navigation. Selection is carried by tint, word colour and weight,
 *  not colour alone. Controlled by the upload screen, which swaps the form
 *  beside it in place rather than navigating. */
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
      className="w-full rounded-full bg-surface-muted p-1 sm:w-auto"
    >
      <ul className="grid grid-cols-2">
        {MODES.map((item) => {
          const Icon = item.icon
          const isActive = mode === item.id

          return (
            <li key={item.id}>
              <button
                type="button"
                onClick={() => onSelect(item.id)}
                aria-current={isActive ? "true" : undefined}
                className={`flex w-full cursor-pointer items-center justify-center gap-2 rounded-full px-2 py-3 text-sm sm:px-4 transition ${FOCUS} ${
                  isActive
                    ? "bg-surface shadow-card text-accent-text font-semibold"
                    : "text-ink-secondary font-medium hover:text-ink"
                }`}
              >
                <Icon size={17} strokeWidth={2} aria-hidden />
                {item.name}
              </button>
            </li>
          )
        })}
      </ul>
    </nav>
  )
}
