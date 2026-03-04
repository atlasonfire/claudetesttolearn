import { NextRequest, NextResponse } from "next/server"
import { prisma } from "@/lib/prisma"
import { getCustomerSession } from "@/lib/session"

export async function GET(request: NextRequest) {
  const session = await getCustomerSession(request)
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
  }

  const { searchParams } = new URL(request.url)
  const page = Math.max(1, parseInt(searchParams.get("page") ?? "1"))
  const limit = Math.min(50, Math.max(1, parseInt(searchParams.get("limit") ?? "20")))
  const skip = (page - 1) * limit

  const [purchases, total] = await Promise.all([
    prisma.purchase.findMany({
      where: { userId: session.sub },
      orderBy: { createdAt: "desc" },
      skip,
      take: limit,
      include: {
        article: {
          select: {
            title: true,
            url: true,
            partner: { select: { websiteName: true } },
          },
        },
      },
    }),
    prisma.purchase.count({ where: { userId: session.sub } }),
  ])

  return NextResponse.json({
    purchases: purchases.map((p) => ({
      id: p.id,
      amountPaid: p.amountPaid.toFixed(2),
      createdAt: p.createdAt,
      article: {
        title: p.article.title,
        url: p.article.url,
      },
      partner: {
        websiteName: p.article.partner.websiteName,
      },
    })),
    total,
    page,
    totalPages: Math.ceil(total / limit),
  })
}
