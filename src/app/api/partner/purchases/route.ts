import { NextRequest, NextResponse } from "next/server"
import { prisma } from "@/lib/prisma"
import { getPartnerSession } from "@/lib/session"

export async function GET(request: NextRequest) {
  const session = await getPartnerSession(request)
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
  }

  const { searchParams } = new URL(request.url)
  const page = Math.max(1, parseInt(searchParams.get("page") ?? "1"))
  const limit = Math.min(50, Math.max(1, parseInt(searchParams.get("limit") ?? "20")))
  const skip = (page - 1) * limit

  const articles = await prisma.article.findMany({
    where: { partnerId: session.sub },
    select: { id: true },
  })
  const articleIds = articles.map((a) => a.id)

  const [purchases, total] = await Promise.all([
    prisma.purchase.findMany({
      where: { articleId: { in: articleIds } },
      orderBy: { createdAt: "desc" },
      skip,
      take: limit,
      include: { article: { select: { title: true, url: true } } },
    }),
    prisma.purchase.count({ where: { articleId: { in: articleIds } } }),
  ])

  return NextResponse.json({
    purchases: purchases.map((p) => ({
      id: p.id,
      amountPaid: p.amountPaid.toFixed(2),
      createdAt: p.createdAt,
      article: { title: p.article.title, url: p.article.url },
    })),
    total,
    page,
    totalPages: Math.ceil(total / limit),
  })
}
