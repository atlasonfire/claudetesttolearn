import { NextRequest, NextResponse } from "next/server"
import { cookies } from "next/headers"
import bcrypt from "bcryptjs"
import { prisma } from "@/lib/prisma"
import { signCustomerToken } from "@/lib/auth"
import { COOKIE_CUSTOMER } from "@/lib/constants"
import { rateLimit, getClientIp } from "@/lib/rateLimit"

export async function POST(request: NextRequest) {
  const ip = getClientIp(request)
  const { allowed: ipAllowed, retryAfterMs: ipRetryMs } = rateLimit(`login:customer:ip:${ip}`, 10, 60_000)
  if (!ipAllowed) {
    return NextResponse.json(
      { error: "Too many login attempts. Please wait and try again." },
      { status: 429, headers: { "Retry-After": String(Math.ceil(ipRetryMs / 1000)) } }
    )
  }

  const body = await request.json()
  const { email, password } = body

  if (!email || !password) {
    return NextResponse.json({ error: "Email and password are required" }, { status: 400 })
  }

  // Per-account rate limit — blocks botnet attacks that rotate source IPs to target
  // one specific account with unlimited password attempts.
  const { allowed: emailAllowed, retryAfterMs: emailRetryMs } = rateLimit(
    `login:customer:email:${String(email).toLowerCase()}`,
    20,
    60 * 60_000
  )
  if (!emailAllowed) {
    return NextResponse.json(
      { error: "Too many login attempts for this account. Please try again later." },
      { status: 429, headers: { "Retry-After": String(Math.ceil(emailRetryMs / 1000)) } }
    )
  }

  const user = await prisma.user.findUnique({ where: { email } })
  if (!user) {
    return NextResponse.json({ error: "Invalid credentials" }, { status: 401 })
  }

  const valid = await bcrypt.compare(password, user.passwordHash)
  if (!valid) {
    return NextResponse.json({ error: "Invalid credentials" }, { status: 401 })
  }

  const token = await signCustomerToken({ sub: user.id, email: user.email, name: user.name, sessionVersion: user.sessionVersion })
  const cookieStore = await cookies()
  cookieStore.set(COOKIE_CUSTOMER, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: 60 * 60 * 24 * 7,
  })

  return NextResponse.json({
    id: user.id,
    email: user.email,
    name: user.name,
    balance: user.balance.toFixed(2),
  })
}
