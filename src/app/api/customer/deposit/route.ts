import { NextRequest, NextResponse } from "next/server"
import { Prisma } from "@/generated/prisma/client"
import { prisma } from "@/lib/prisma"
import { getCustomerSession } from "@/lib/session"
import { BALANCE_CAP, MIN_DEPOSIT } from "@/lib/constants"
import { rateLimit } from "@/lib/rateLimit"

// Carries cap-exceeded context out of the serializable transaction
class CapExceededError extends Error {
  constructor(public readonly maxAllowed: Prisma.Decimal) {
    super("CAP_EXCEEDED")
  }
}

export async function POST(request: NextRequest) {
  const session = await getCustomerSession(request)
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
  }

  // Per-user rate limit: max 10 deposits per hour
  const { allowed, retryAfterMs } = rateLimit(`deposit:user:${session.sub}`, 10, 60 * 60_000)
  if (!allowed) {
    return NextResponse.json(
      { error: "Too many deposit attempts. Please try again later." },
      { status: 429, headers: { "Retry-After": String(Math.ceil(retryAfterMs / 1000)) } }
    )
  }

  const body = await request.json()
  const { amount, method, last4 } = body

  if (!amount || !method || !last4) {
    return NextResponse.json({ error: "amount, method, and last4 are required" }, { status: 400 })
  }
  if (method !== "CREDIT_CARD" && method !== "BANK_ACCOUNT") {
    return NextResponse.json({ error: "method must be CREDIT_CARD or BANK_ACCOUNT" }, { status: 400 })
  }
  if (!/^\d{4}$/.test(last4)) {
    return NextResponse.json({ error: "last4 must be exactly 4 digits" }, { status: 400 })
  }

  if (typeof amount !== "number" || !isFinite(amount)) {
    return NextResponse.json({ error: "amount must be a finite number" }, { status: 400 })
  }
  const depositAmount = amount
  if (depositAmount < MIN_DEPOSIT) {
    return NextResponse.json(
      { error: `Deposit amount must be at least $${MIN_DEPOSIT}` },
      { status: 400 }
    )
  }

  try {
    // Re-read balance and apply cap check INSIDE a serializable transaction to prevent
    // concurrent deposits from bypassing the $200 cap via a race condition.
    // Use Prisma.Decimal for all money arithmetic to avoid IEEE 754 float precision errors.
    const depositDecimal = new Prisma.Decimal(depositAmount)
    const capDecimal = new Prisma.Decimal(BALANCE_CAP)

    const { updatedUser, deposit } = await prisma.$transaction(
      async (tx) => {
        const user = await tx.user.findUnique({ where: { id: session.sub } })
        if (!user) throw new Error("USER_NOT_FOUND")

        const projected = user.balance.plus(depositDecimal)
        if (projected.greaterThan(capDecimal)) {
          throw new CapExceededError(capDecimal.minus(user.balance))
        }

        const [updatedUser, deposit] = await Promise.all([
          tx.user.update({
            where: { id: session.sub },
            data: { balance: { increment: depositDecimal } },
          }),
          tx.deposit.create({
            data: { userId: session.sub, amount: depositDecimal, method, last4 },
          }),
        ])
        return { updatedUser, deposit }
      },
      { isolationLevel: "Serializable" }
    )

    return NextResponse.json({
      newBalance: updatedUser.balance.toFixed(2),
      deposit: {
        id: deposit.id,
        amount: deposit.amount.toFixed(2),
        method: deposit.method,
        last4: deposit.last4,
        createdAt: deposit.createdAt,
      },
    })
  } catch (err) {
    if (err instanceof CapExceededError) {
      return NextResponse.json(
        {
          error: `Deposit would exceed the $${BALANCE_CAP} balance cap. You can deposit at most $${err.maxAllowed.toFixed(2)} more.`,
        },
        { status: 400 }
      )
    }
    if (err instanceof Error && err.message === "USER_NOT_FOUND") {
      return NextResponse.json({ error: "User not found" }, { status: 404 })
    }
    throw err
  }
}
