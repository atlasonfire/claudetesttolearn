import { NextRequest, NextResponse } from "next/server"
import { prisma } from "@/lib/prisma"
import { getCustomerSession } from "@/lib/session"
import { rateLimit } from "@/lib/rateLimit"

class PurchaseError extends Error {
  constructor(message: string, public readonly status: number) {
    super(message)
  }
}

export async function POST(request: NextRequest) {
  const session = await getCustomerSession(request)
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
  }

  // Per-user rate limit: max 30 purchases per hour
  const { allowed, retryAfterMs } = rateLimit(`purchase:user:${session.sub}`, 30, 60 * 60_000)
  if (!allowed) {
    return NextResponse.json(
      { error: "Too many purchase attempts. Please try again later." },
      { status: 429, headers: { "Retry-After": String(Math.ceil(retryAfterMs / 1000)) } }
    )
  }

  const body = await request.json()
  const { articleId } = body

  if (!articleId) {
    return NextResponse.json({ error: "articleId is required" }, { status: 400 })
  }

  // Pre-check article existence for a fast failure path. The balance check is
  // re-validated inside the serializable transaction below.
  const article = await prisma.article.findUnique({ where: { id: articleId } })
  if (!article || !article.isActive) {
    return NextResponse.json({ error: "Article not found or not available" }, { status: 404 })
  }

  try {
    const { updatedUser, purchase } = await prisma.$transaction(
      async (tx) => {
        // Re-check duplicate purchase inside the transaction to cover concurrent
        // identical requests both passing the pre-check above.
        const alreadyPurchased = await tx.purchase.findUnique({
          where: { userId_articleId: { userId: session.sub, articleId } },
        })
        if (alreadyPurchased) throw new PurchaseError("Article already purchased", 400)

        // Re-read balance inside the serializable transaction to prevent concurrent
        // purchases of different articles from draining the balance below zero.
        const user = await tx.user.findUnique({ where: { id: session.sub } })
        if (!user) throw new PurchaseError("User not found", 404)

        if (user.balance.lessThan(article.price)) {
          throw new PurchaseError(
            `Insufficient balance. Article costs $${article.price.toFixed(2)}, you have $${user.balance.toFixed(2)}.`,
            400
          )
        }

        const updatedUser = await tx.user.update({
          where: { id: session.sub },
          data: { balance: { decrement: article.price } },
        })
        await tx.partner.update({
          where: { id: article.partnerId },
          data: { balance: { increment: article.price } },
        })
        const purchase = await tx.purchase.create({
          data: { userId: session.sub, articleId, amountPaid: article.price },
        })
        return { updatedUser, purchase }
      },
      { isolationLevel: "Serializable" }
    )

    return NextResponse.json({
      purchase: {
        id: purchase.id,
        articleId: purchase.articleId,
        amountPaid: purchase.amountPaid.toFixed(2),
        createdAt: purchase.createdAt,
      },
      newBalance: updatedUser.balance.toFixed(2),
    })
  } catch (err) {
    if (err instanceof PurchaseError) {
      return NextResponse.json({ error: err.message }, { status: err.status })
    }
    throw err
  }
}
