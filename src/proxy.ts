import { NextRequest, NextResponse } from "next/server"
import { verifyCustomerToken, verifyPartnerToken } from "@/lib/auth"
import { COOKIE_CUSTOMER, COOKIE_PARTNER } from "@/lib/constants"

export async function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl

  // Customer dashboard — requires valid customer session
  if (pathname.startsWith("/customer/dashboard")) {
    const token = request.cookies.get(COOKIE_CUSTOMER)?.value
    if (!token) {
      return NextResponse.redirect(new URL("/customer/login", request.url))
    }
    const session = await verifyCustomerToken(token)
    if (!session) {
      return NextResponse.redirect(new URL("/customer/login", request.url))
    }
    return NextResponse.next()
  }

  // Partner dashboard — requires valid partner session
  if (pathname.startsWith("/partner/dashboard")) {
    const token = request.cookies.get(COOKIE_PARTNER)?.value
    if (!token) {
      return NextResponse.redirect(new URL("/partner/login", request.url))
    }
    const session = await verifyPartnerToken(token)
    if (!session) {
      return NextResponse.redirect(new URL("/partner/login", request.url))
    }
    return NextResponse.next()
  }

  // Redirect already-logged-in customers away from auth pages
  if (pathname === "/customer/login" || pathname === "/customer/register") {
    const token = request.cookies.get(COOKIE_CUSTOMER)?.value
    if (token) {
      const session = await verifyCustomerToken(token)
      if (session) {
        return NextResponse.redirect(new URL("/customer/dashboard", request.url))
      }
    }
  }

  // Redirect already-logged-in partners away from auth pages
  if (pathname === "/partner/login" || pathname === "/partner/register") {
    const token = request.cookies.get(COOKIE_PARTNER)?.value
    if (token) {
      const session = await verifyPartnerToken(token)
      if (session) {
        return NextResponse.redirect(new URL("/partner/dashboard", request.url))
      }
    }
  }

  return NextResponse.next()
}

export const config = {
  matcher: [
    "/customer/dashboard/:path*",
    "/customer/login",
    "/customer/register",
    "/partner/dashboard/:path*",
    "/partner/login",
    "/partner/register",
  ],
}
