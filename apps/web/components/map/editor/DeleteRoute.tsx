"use client"

import { Trash2 } from "lucide-react"
import { useRouter } from "next/navigation"

export default function DeleteRoute({ id, revision, name }: { id: string, revision: number, name: string }) {
  const router = useRouter()
  async function remove() {
    if (!confirm(`Delete “${name}”?`)) return
    const response = await fetch("/api/routes", {
      method: "DELETE", headers: { "content-type": "application/json" }, body: JSON.stringify({ id, revision }),
    }).catch(() => null)
    if (!response?.ok) alert("Could not delete this route. Refresh and try again.")
    else router.refresh()
  }
  return <button type="button" aria-label={`Delete ${name}`} onClick={remove} className="p-3 text-ink-secondary hover:text-danger-text"><Trash2 size={18} /></button>
}
