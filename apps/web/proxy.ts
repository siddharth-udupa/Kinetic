import { type NextRequest, NextResponse } from "next/server"

export function proxy(req: NextRequest) {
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
