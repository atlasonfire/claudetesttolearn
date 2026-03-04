import { cookies } from "next/headers"
import { redirect } from "next/navigation"
import { verifyCustomerToken } from "@/lib/auth"
import { COOKIE_CUSTOMER } from "@/lib/constants"
import { prisma } from "@/lib/prisma"
import CustomerDashboardClient from "./CustomerDashboardClient"

export default async function CustomerDashboardPage() {
  const cookieStore = await cookies()
  const token = cookieStore.get(COOKIE_CUSTOMER)?.value
  if (!token) redirect("/customer/login")

  const session = await verifyCustomerToken(token)
  if (!session) redirect("/customer/login")

  const user = await prisma.user.findUnique({ where: { id: session.sub } })
  if (!user) redirect("/customer/login")

  const recentPurchases = await prisma.purchase.findMany({
    where: { userId: user.id },
    orderBy: { createdAt: "desc" },
    take: 20,
    include: {
      article: {
        select: {
          title: true,
          url: true,
          partner: { select: { websiteName: true } },
        },
      },
    },
  })

  return (
    <CustomerDashboardClient
      user={{ id: user.id, name: user.name, email: user.email, balance: user.balance.toFixed(2) }}
      initialPurchases={recentPurchases.map((p) => ({
        id: p.id,
        amountPaid: p.amountPaid.toFixed(2),
        createdAt: p.createdAt.toISOString(),
        article: { title: p.article.title, url: p.article.url },
        partner: { websiteName: p.article.partner.websiteName },
      }))}
    />
  )
}
