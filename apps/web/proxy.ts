import { type NextRequest, NextResponse } from "next/server"

export function proxy(req: NextRequest) {
  if (process.env.NODE_ENV === "development" && req.method === "GET" && req.nextUrl.pathname === "/dashboard") {
    // Distinguish full reloads from App Router requests without logging cookies or URLs.
    console.debug("[dashboard]", {
      destination: req.headers.get("sec-fetch-dest"),
      mode: req.headers.get("sec-fetch-mode"),
      userActivated: req.headers.has("sec-fetch-user"),
      rsc: req.headers.has("rsc"),
      prefetch: req.headers.has("next-router-prefetch"),
      hmr: req.headers.has("next-hmr-refresh"),
    })
  }

  const sessionCookie = req.cookies.get("better-auth.session_token") ??
    req.cookies.get("__Secure-better-auth.session_token")

  const protectedRoutes = ["/dashboard", "/upload", "/maps", "/settings"]
  const isProtectedRoute = protectedRoutes.some((route) =>
    req.nextUrl.pathname.startsWith(route)
  )

  if (isProtectedRoute && !sessionCookie?.value) {
    const loginUrl = new URL("/auth", req.url)
    /* Search too, so a link like `/upload?mode=file` still opens the right
       view after signing in. */
    loginUrl.searchParams.set(
      "callbackUrl",
      `${req.nextUrl.pathname}${req.nextUrl.search}`
    )
    return NextResponse.redirect(loginUrl)
  }

  return NextResponse.next()
}

export const config = {
  matcher: ["/dashboard/:path*", "/maps/:path*", "/upload/:path*", "/settings/:path*"]
}
