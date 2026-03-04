import { NextRequest, NextResponse } from "next/server"
import { createHash, timingSafeEqual } from "crypto"
import { prisma } from "@/lib/prisma"

// Called by a cron job on the 1st of each month.
// Protect with Authorization: Bearer <CRON_SECRET>
export async function POST(request: NextRequest) {
  const secret = process.env.CRON_SECRET
  if (!secret) {
    return NextResponse.json({ error: "CRON_SECRET not configured" }, { status: 500 })
  }

  const auth = request.headers.get("authorization") ?? ""
  // Hash both values to fixed-length buffers so timingSafeEqual can compare them
  // without leaking the expected length via short-circuit string comparison.
  const expectedHash = createHash("sha256").update(`Bearer ${secret}`).digest()
  const providedHash = createHash("sha256").update(auth).digest()
  if (!timingSafeEqual(expectedHash, providedHash)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
  }

  // Find all partners with a positive balance
  const partners = await prisma.partner.findMany({
    where: { balance: { gt: 0 } },
  })

  if (partners.length === 0) {
    return NextResponse.json({ processed: 0, payouts: [] })
  }

  // For each partner: reset balance to 0 and create a Payout record
  const results = await Promise.all(
    partners.map((partner) =>
      prisma.$transaction(async (tx) => {
        await tx.partner.update({
          where: { id: partner.id },
          data: { balance: 0 },
        })
        const payout = await tx.payout.create({
          data: {
            partnerId: partner.id,
            amount: partner.balance,
          },
        })
        return { partnerId: partner.id, payoutId: payout.id, amount: payout.amount.toFixed(2) }
      })
    )
  )

  return NextResponse.json({ processed: results.length, payouts: results })
}
