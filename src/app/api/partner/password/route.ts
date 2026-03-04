import { NextRequest, NextResponse } from "next/server"
import { cookies } from "next/headers"
import bcrypt from "bcryptjs"
import { prisma } from "@/lib/prisma"
import { getPartnerSession } from "@/lib/session"
import { signPartnerToken } from "@/lib/auth"
import { COOKIE_PARTNER } from "@/lib/constants"
import { rateLimit } from "@/lib/rateLimit"

/**
 * POST /api/partner/password
 * Changes the authenticated partner's password.
 * Increments sessionVersion to revoke all other active sessions.
 * Issues a new token for the current session so the user stays logged in.
 */
export async function POST(request: NextRequest) {
  const session = await getPartnerSession(request)
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
  }

  // Rate limit: max 5 password change attempts per hour per user
  const { allowed, retryAfterMs } = rateLimit(`password:partner:${session.sub}`, 5, 60 * 60_000)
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

  const partner = await prisma.partner.findUnique({ where: { id: session.sub } })
  if (!partner) {
    return NextResponse.json({ error: "Partner not found" }, { status: 404 })
  }

  const valid = await bcrypt.compare(currentPassword, partner.passwordHash)
  if (!valid) {
    return NextResponse.json({ error: "Current password is incorrect" }, { status: 401 })
  }

  const newHash = await bcrypt.hash(newPassword, 12)

  // Increment sessionVersion to revoke all other active sessions, then
  // issue a fresh token for this session with the new version.
  const updated = await prisma.partner.update({
    where: { id: session.sub },
    data: {
      passwordHash: newHash,
      sessionVersion: { increment: 1 },
    },
  })

  const token = await signPartnerToken({
    sub: updated.id,
    email: updated.email,
    name: updated.name,
    websiteName: updated.websiteName,
    sessionVersion: updated.sessionVersion,
  })
  const cookieStore = await cookies()
  cookieStore.set(COOKIE_PARTNER, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: 60 * 60 * 24 * 7,
  })

  return NextResponse.json({ success: true })
}
