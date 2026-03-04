import { NextRequest, NextResponse } from "next/server"
import { prisma } from "@/lib/prisma"
import { rateLimit } from "@/lib/rateLimit"

export async function GET(request: NextRequest) {
  const authHeader = request.headers.get("Authorization")
  const apiKey = authHeader?.replace("Bearer ", "").trim()
  if (!apiKey) {
    return NextResponse.json({ error: "Missing API key" }, { status: 401 })
  }

  const partner = await prisma.partner.findUnique({ where: { apiKey } })
  if (!partner) {
    return NextResponse.json({ error: "Invalid API key" }, { status: 401 })
  }

  // Per-key rate limit: 600 requests per minute (10/s) — generous for high-traffic sites
  const { allowed, retryAfterMs } = rateLimit(`v1:entitlement:${apiKey}`, 600, 60_000)
  if (!allowed) {
    return NextResponse.json(
      { error: "Rate limit exceeded. Reduce request frequency." },
      { status: 429, headers: { "Retry-After": String(Math.ceil(retryAfterMs / 1000)) } }
    )
  }

  const { searchParams } = new URL(request.url)
  const customerId = searchParams.get("customerId")
  const url = searchParams.get("url")

  if (!customerId || !url) {
    return NextResponse.json({ error: "customerId and url query parameters are required" }, { status: 400 })
  }

  const article = await prisma.article.findFirst({
    where: { partnerId: partner.id, url, isActive: true },
  })
  if (!article) {
    return NextResponse.json({ error: "Article not found or inactive" }, { status: 404 })
  }

  const purchase = await prisma.purchase.findUnique({
    where: { userId_articleId: { userId: customerId, articleId: article.id } },
  })

  if (purchase) {
    return NextResponse.json({ entitled: true, articleId: article.id })
  }

  return NextResponse.json({
    entitled: false,
    articleId: article.id,
    price: article.price.toFixed(2),
  })
}
