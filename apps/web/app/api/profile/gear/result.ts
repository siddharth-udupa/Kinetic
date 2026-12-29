import { NextResponse } from "next/server"

export function gearResult(result: object | string | null) {
  if (typeof result !== "string") return result
  const error = result === "retired"
    ? "That item was retired. Choose another item or reactivate it in Gear."
    : "Your gear changed. Close this form and try again."
  return NextResponse.json({ error }, { status: 409 })
}
