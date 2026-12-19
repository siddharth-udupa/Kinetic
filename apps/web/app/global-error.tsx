"use client"

import { APP_NAME } from "@repo/shared"
import RecoveryPage from "@/components/RecoveryPage"
import "./globals.css"

export default function GlobalError({ error }: { error: Error & { digest?: string } }) {
  const title = `${APP_NAME} couldn't start`
  return (
    <html lang="en">
      <head>
        <title>{title}</title>
      </head>
      <body className="flex min-h-dvh flex-col font-sans antialiased">
        <RecoveryPage
          title={title}
          description="Reload the page to try again. If it still won't open, come back in a few minutes."
          retry={() => window.location.reload()}
          retryLabel="Reload page"
          digest={error?.digest}
        />
      </body>
    </html>
  )
}
