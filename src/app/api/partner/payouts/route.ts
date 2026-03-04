import { NextRequest, NextResponse } from "next/server"
import { prisma } from "@/lib/prisma"
import { getPartnerSession } from "@/lib/session"

export async function GET(request: NextRequest) {
  const session = await getPartnerSession(request)
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
  }

  const [partner, payouts] = await Promise.all([
    prisma.partner.findUnique({ where: { id: session.sub } }),
    prisma.payout.findMany({
      where: { partnerId: session.sub },
      orderBy: { createdAt: "desc" },
    }),
  ])

  const totalEarned = payouts.reduce(
    (sum, p) => sum + parseFloat(p.amount.toString()),
    0
  )

  return NextResponse.json({
    payouts: payouts.map((p) => ({
      id: p.id,
      amount: p.amount.toFixed(2),
      status: p.status,
      paidAt: p.paidAt,
      createdAt: p.createdAt,
    })),
    totalEarned: totalEarned.toFixed(2),
    pendingBalance: partner ? partner.balance.toFixed(2) : "0.00",
  })
}

