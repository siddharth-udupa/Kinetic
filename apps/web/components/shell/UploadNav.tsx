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
      className="overflow-hidden rounded-2xl border border-line bg-surface"
    >
      <p className="border-b border-line px-4 py-3 text-[11px] font-semibold tracking-widest text-ink-muted uppercase">
        Upload activity
      </p>

      <ul>
        {MODES.map((item) => {
          const Icon = item.icon
          const isActive = mode === item.id

          return (
            <li key={item.id} className="border-b border-line last:border-b-0">
              <button
                type="button"
                onClick={() => onSelect(item.id)}
                aria-current={isActive ? "true" : undefined}
                className={`flex w-full cursor-pointer items-center gap-3 border-l-[3px] py-3.5 pr-4 pl-3.25 text-left text-[14px] transition ${FOCUS} ${
                  isActive
                    ? "border-l-accent bg-accent-soft text-accent-text font-semibold"
                    : "border-l-transparent text-ink-secondary font-medium"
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
