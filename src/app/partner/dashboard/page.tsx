import { cookies } from "next/headers"
import { redirect } from "next/navigation"
import { verifyPartnerToken } from "@/lib/auth"
import { COOKIE_PARTNER } from "@/lib/constants"
import { prisma } from "@/lib/prisma"
import PartnerDashboardClient from "./PartnerDashboardClient"

export default async function PartnerDashboardPage() {
  const cookieStore = await cookies()
  const token = cookieStore.get(COOKIE_PARTNER)?.value
  if (!token) redirect("/partner/login")

  const session = await verifyPartnerToken(token)
  if (!session) redirect("/partner/login")

  const partner = await prisma.partner.findUnique({ where: { id: session.sub } })
  if (!partner) redirect("/partner/login")

  const articles = await prisma.article.findMany({
    where: { partnerId: partner.id },
    orderBy: { createdAt: "desc" },
    include: { _count: { select: { purchases: true } } },
  })

  return (
    <PartnerDashboardClient
      partner={{
        id: partner.id,
        name: partner.name,
        email: partner.email,
        websiteName: partner.websiteName,
        websiteUrl: partner.websiteUrl,
        apiKey: partner.apiKey,
        balance: partner.balance.toFixed(2),
      }}
      initialArticles={articles.map((a) => ({
        id: a.id,
        url: a.url,
        title: a.title,
        price: a.price.toFixed(2),
        isActive: a.isActive,
        createdAt: a.createdAt.toISOString(),
        purchaseCount: a._count.purchases,
      }))}
    />
  )
}
