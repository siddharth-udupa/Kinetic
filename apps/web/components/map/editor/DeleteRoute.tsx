"use client"

import { Trash2 } from "lucide-react"
import { useState } from "react"

export default function DeleteRoute({ accountId, id, revision, name, onDelete }: {
  accountId: string, id: string, revision: number, name: string, onDelete: (id: string) => void
}) {
  const [busy, setBusy] = useState(false)
  async function remove() {
    if (!confirm(`Delete “${name}”?`)) return
    setBusy(true)
    const response = await fetch("/api/routes", {
      method: "DELETE", headers: { "content-type": "application/json", "x-route-account": accountId },
      body: JSON.stringify({ id, revision }),
    }).catch(() => null)
    setBusy(false)
    if (!response?.ok) alert("Could not delete this route. Refresh and try again.")
    else onDelete(id)
  }
  return <button type="button" aria-label={`Delete ${name}`} disabled={busy} onClick={remove} className="p-3 text-ink-secondary hover:text-danger-text"><Trash2 size={18} /></button>
}
