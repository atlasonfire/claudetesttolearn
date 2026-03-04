import { NextRequest, NextResponse } from "next/server"
import { cookies } from "next/headers"
import bcrypt from "bcryptjs"
import { prisma } from "@/lib/prisma"
import { signCustomerToken } from "@/lib/auth"
import { COOKIE_CUSTOMER } from "@/lib/constants"
import { rateLimit, getClientIp } from "@/lib/rateLimit"

export async function POST(request: NextRequest) {
  const ip = getClientIp(request)
  const { allowed, retryAfterMs } = rateLimit(`register:customer:${ip}`, 5, 60 * 60_000)
  if (!allowed) {
    return NextResponse.json(
      { error: "Too many registration attempts. Please try again later." },
      { status: 429, headers: { "Retry-After": String(Math.ceil(retryAfterMs / 1000)) } }
    )
  }

  const body = await request.json()
  const { name, email, password } = body

  if (!name || !email || !password) {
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

  const existing = await prisma.user.findUnique({ where: { email } })
  if (existing) {
    return NextResponse.json({ error: "Email already registered" }, { status: 400 })
  }

  const passwordHash = await bcrypt.hash(password, 12)
  const user = await prisma.user.create({
    data: { name, email, passwordHash },
  })

  const token = await signCustomerToken({ sub: user.id, email: user.email, name: user.name, sessionVersion: 0 })
  const cookieStore = await cookies()
  cookieStore.set(COOKIE_CUSTOMER, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: 60 * 60 * 24 * 7,
  })

  return NextResponse.json(
    { id: user.id, email: user.email, name: user.name, balance: "0.00" },
    { status: 201 }
  )
}
