export default function UploadLayout({
  children,
}: Readonly<{
  children: React.ReactNode
}>) {
  return (
    /* Padded off the shared `--shell-header-h`, so this tracks the header at
       both breakpoints. */
    <div
      className="w-full py-4 sm:py-6"
      style={{ minHeight: "calc(100dvh - var(--shell-header-h))" }}
    >
      {children}
    </div>
  )
}
