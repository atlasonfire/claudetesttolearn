import { NextRequest, NextResponse } from "next/server"
import { cookies } from "next/headers"
import bcrypt from "bcryptjs"
import { prisma } from "@/lib/prisma"
import { getCustomerSession } from "@/lib/session"
import { signCustomerToken } from "@/lib/auth"
import { COOKIE_CUSTOMER } from "@/lib/constants"
import { rateLimit } from "@/lib/rateLimit"

/**
 * POST /api/customer/password
 * Changes the authenticated customer's password.
 * Increments sessionVersion to revoke all other active sessions.
 * Issues a new token for the current session so the user stays logged in.
 */
export async function POST(request: NextRequest) {
  const session = await getCustomerSession(request)
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
  }

  // Rate limit: max 5 password change attempts per hour per user
  const { allowed, retryAfterMs } = rateLimit(`password:customer:${session.sub}`, 5, 60 * 60_000)
  if (!allowed) {
    return NextResponse.json(
      { error: "Too many password change attempts. Please try again later." },
      { status: 429, headers: { "Retry-After": String(Math.ceil(retryAfterMs / 1000)) } }
    )
  }

  const body = await request.json()
  const { currentPassword, newPassword } = body

  if (!currentPassword || !newPassword) {
    return NextResponse.json({ error: "currentPassword and newPassword are required" }, { status: 400 })
  }
  if (typeof newPassword !== "string" || newPassword.length < 8) {
    return NextResponse.json({ error: "New password must be at least 8 characters" }, { status: 400 })
  }
  if (newPassword.length > 128) {
    return NextResponse.json({ error: "New password must be 128 characters or fewer" }, { status: 400 })
  }

  const user = await prisma.user.findUnique({ where: { id: session.sub } })
  if (!user) {
    return NextResponse.json({ error: "User not found" }, { status: 404 })
  }

  const valid = await bcrypt.compare(currentPassword, user.passwordHash)
  if (!valid) {
    return NextResponse.json({ error: "Current password is incorrect" }, { status: 401 })
  }

  const newHash = await bcrypt.hash(newPassword, 12)

  // Increment sessionVersion to revoke all other active sessions, then
  // issue a fresh token for this session with the new version.
  const updated = await prisma.user.update({
    where: { id: session.sub },
    data: {
      passwordHash: newHash,
      sessionVersion: { increment: 1 },
    },
  })

  const token = await signCustomerToken({
    sub: updated.id,
    email: updated.email,
    name: updated.name,
    sessionVersion: updated.sessionVersion,
  })
  const cookieStore = await cookies()
  cookieStore.set(COOKIE_CUSTOMER, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: 60 * 60 * 24 * 7,
  })

  return NextResponse.json({ success: true })
}
