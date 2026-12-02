"use client"

import { FileUp, PenSquare } from "lucide-react"
import { useTheme } from "@/hooks/useTheme"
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
  const { colors } = useTheme()

  return (
    <nav
      aria-label="Upload activity"
      className="overflow-hidden rounded-2xl border"
      style={{ backgroundColor: colors.surface, borderColor: colors.line }}
    >
      <p
        className="border-b px-4 py-3 text-[11px] font-semibold tracking-widest uppercase"
        style={{ borderColor: colors.line, color: colors.inkMuted }}
      >
        Upload activity
      </p>

      <ul>
        {MODES.map((item) => {
          const Icon = item.icon
          const isActive = mode === item.id

          return (
            <li key={item.id} className="border-b last:border-b-0" style={{ borderColor: colors.line }}>
              <button
                type="button"
                onClick={() => onSelect(item.id)}
                aria-current={isActive ? "true" : undefined}
                className={`flex w-full cursor-pointer items-center gap-3 px-4 py-3.5 text-left text-[14px] transition ${FOCUS} ${
                  isActive ? "font-semibold" : "font-medium"
                }`}
                style={{
                  backgroundColor: isActive ? colors.accentSoft : "transparent",
                  color: isActive ? colors.accentText : colors.inkSecondary,
                  boxShadow: isActive ? `inset 3px 0 0 0 ${colors.accent}` : "none",
                }}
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
