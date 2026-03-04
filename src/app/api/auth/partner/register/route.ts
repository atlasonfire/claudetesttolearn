import { NextRequest, NextResponse } from "next/server"
import { cookies } from "next/headers"
import bcrypt from "bcryptjs"
import { randomUUID } from "crypto"
import { prisma } from "@/lib/prisma"
import { signPartnerToken } from "@/lib/auth"
import { COOKIE_PARTNER } from "@/lib/constants"
import { rateLimit, getClientIp } from "@/lib/rateLimit"

export async function POST(request: NextRequest) {
  const ip = getClientIp(request)
  const { allowed, retryAfterMs } = rateLimit(`register:partner:${ip}`, 5, 60 * 60_000)
  if (!allowed) {
    return NextResponse.json(
      { error: "Too many registration attempts. Please try again later." },
      { status: 429, headers: { "Retry-After": String(Math.ceil(retryAfterMs / 1000)) } }
    )
  }

  const body = await request.json()
  const { name, email, password, websiteName, websiteUrl } = body

  if (!name || !email || !password || !websiteName || !websiteUrl) {
    return NextResponse.json({ error: "All fields are required" }, { status: 400 })
  }
  if (typeof name !== "string" || name.length > 100) {
    return NextResponse.json({ error: "Name must be 100 characters or fewer" }, { status: 400 })
  }
  if (typeof email !== "string" || email.length > 254) {
    return NextResponse.json({ error: "Email must be 254 characters or fewer" }, { status: 400 })
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return NextResponse.json({ error: "Invalid email address" }, { status: 400 })
  }
  if (typeof password !== "string" || password.length < 8) {
    return NextResponse.json({ error: "Password must be at least 8 characters" }, { status: 400 })
  }
  // Cap password length to prevent bcrypt silent truncation confusion and excessive hashing cost
  if (password.length > 128) {
    return NextResponse.json({ error: "Password must be 128 characters or fewer" }, { status: 400 })
  }
  if (typeof websiteName !== "string" || websiteName.length > 200) {
    return NextResponse.json({ error: "Website name must be 200 characters or fewer" }, { status: 400 })
  }
  if (typeof websiteUrl !== "string" || websiteUrl.length > 2048) {
    return NextResponse.json({ error: "Website URL must be 2048 characters or fewer" }, { status: 400 })
  }
  if (!/^https?:\/\/.+/.test(websiteUrl)) {
    return NextResponse.json({ error: "Website URL must start with http:// or https://" }, { status: 400 })
  }

  const existing = await prisma.partner.findUnique({ where: { email } })
  if (existing) {
    return NextResponse.json({ error: "Email already registered" }, { status: 400 })
  }

  const passwordHash = await bcrypt.hash(password, 12)
  const apiKey = randomUUID()
  const partner = await prisma.partner.create({
    data: { name, email, passwordHash, websiteName, websiteUrl, apiKey },
  })

  const token = await signPartnerToken({
    sub: partner.id,
    email: partner.email,
    name: partner.name,
    websiteName: partner.websiteName,
    sessionVersion: 0,
  })
  const cookieStore = await cookies()
  cookieStore.set(COOKIE_PARTNER, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: 60 * 60 * 24 * 7,
  })

  return NextResponse.json(
    {
      id: partner.id,
      email: partner.email,
      name: partner.name,
      websiteName: partner.websiteName,
      websiteUrl: partner.websiteUrl,
      apiKey: partner.apiKey,
    },
    { status: 201 }
  )
}
