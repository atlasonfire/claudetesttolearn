import { NextRequest, NextResponse } from "next/server"
import { prisma } from "@/lib/prisma"
import { getPartnerSession } from "@/lib/session"

export async function GET(request: NextRequest) {
  const session = await getPartnerSession(request)
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
  }

  // Get all articles for this partner
  const articles = await prisma.article.findMany({
    where: { partnerId: session.sub },
    select: { id: true },
  })
  const articleIds = articles.map((a) => a.id)

  if (articleIds.length === 0) {
    return NextResponse.json({
      totalRevenue: "0.00",
      totalPurchases: 0,
      topArticlesByRevenue: [],
      topArticlesByPurchases: [],
      revenueByDay: [],
    })
  }

  const purchases = await prisma.purchase.findMany({
    where: { articleId: { in: articleIds } },
    include: { article: { select: { title: true, url: true } } },
    orderBy: { createdAt: "asc" },
  })

  // Totals
  const totalRevenue = purchases.reduce(
    (sum, p) => sum + parseFloat(p.amountPaid.toString()),
    0
  )
  const totalPurchases = purchases.length

  // Per-article aggregates
  const articleStats: Record<
    string,
    { id: string; title: string; url: string; revenue: number; count: number }
  > = {}
  for (const p of purchases) {
    if (!articleStats[p.articleId]) {
      articleStats[p.articleId] = {
        id: p.articleId,
        title: p.article.title,
        url: p.article.url,
        revenue: 0,
        count: 0,
      }
    }
    articleStats[p.articleId].revenue += parseFloat(p.amountPaid.toString())
    articleStats[p.articleId].count += 1
  }

  const statsArray = Object.values(articleStats)
  const topArticlesByRevenue = [...statsArray]
    .sort((a, b) => b.revenue - a.revenue)
    .slice(0, 5)
    .map((a) => ({ ...a, revenue: a.revenue.toFixed(2), purchaseCount: a.count }))
  const topArticlesByPurchases = [...statsArray]
    .sort((a, b) => b.count - a.count)
    .slice(0, 5)
    .map((a) => ({ ...a, revenue: a.revenue.toFixed(2), purchaseCount: a.count }))

  // Revenue by day for the last 30 days
  const thirtyDaysAgo = new Date()
  thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 29)
  thirtyDaysAgo.setHours(0, 0, 0, 0)

  const revenueByDayMap: Record<string, { revenue: number; count: number }> = {}
  for (let i = 0; i < 30; i++) {
    const d = new Date(thirtyDaysAgo)
    d.setDate(d.getDate() + i)
    const key = d.toISOString().split("T")[0]
    revenueByDayMap[key] = { revenue: 0, count: 0 }
  }

  for (const p of purchases) {
    if (p.createdAt >= thirtyDaysAgo) {
      const key = p.createdAt.toISOString().split("T")[0]
      if (revenueByDayMap[key]) {
        revenueByDayMap[key].revenue += parseFloat(p.amountPaid.toString())
        revenueByDayMap[key].count += 1
      }
    }
  }

  const revenueByDay = Object.entries(revenueByDayMap).map(([date, data]) => ({
    date,
    revenue: data.revenue.toFixed(2),
    purchases: data.count,
  }))

  return NextResponse.json({
    totalRevenue: totalRevenue.toFixed(2),
    totalPurchases,
    topArticlesByRevenue,
    topArticlesByPurchases,
    revenueByDay,
  })
}
