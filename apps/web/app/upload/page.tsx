import { headers } from "next/headers"
import { redirect } from "next/navigation"
import UploadScreen from "@/components/upload/UploadScreen"
import { auth } from "@/lib/auth"

export default async function UploadPage({ searchParams }: {
  searchParams: Promise<{ mode?: string }>
}) {
  const session = await auth.api.getSession({ headers: await headers() })
  if (!session) {
    const callbackUrl = (await searchParams).mode === "file" ? "/upload?mode=file" : "/upload"
    redirect(`/auth?${new URLSearchParams({ callbackUrl })}`)
  }

  return <UploadScreen key={session.user.id} accountId={session.user.id} />
}
