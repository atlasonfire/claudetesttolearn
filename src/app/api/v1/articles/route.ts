import { NextRequest, NextResponse } from "next/server"
import { prisma } from "@/lib/prisma"
import { rateLimit } from "@/lib/rateLimit"

async function getPartnerFromApiKey(request: NextRequest) {
  const authHeader = request.headers.get("Authorization")
  const apiKey = authHeader?.replace("Bearer ", "").trim()
  if (!apiKey) return { partner: null, apiKey: null }
  const partner = await prisma.partner.findUnique({ where: { apiKey } })
  return { partner, apiKey }
}

export async function POST(request: NextRequest) {
  const { partner, apiKey } = await getPartnerFromApiKey(request)
  if (!partner || !apiKey) {
    return NextResponse.json({ error: "Invalid or missing API key" }, { status: 401 })
  }

  // Per-key rate limit: 100 article creations per hour
  const { allowed, retryAfterMs } = rateLimit(`v1:articles:${apiKey}`, 100, 60 * 60_000)
  if (!allowed) {
    return NextResponse.json(
      { error: "Rate limit exceeded. Reduce request frequency." },
      { status: 429, headers: { "Retry-After": String(Math.ceil(retryAfterMs / 1000)) } }
    )
  }

  const body = await request.json()
  const { url, title, price } = body

  if (!url || !title || price === undefined) {
    return NextResponse.json({ error: "url, title, and price are required" }, { status: 400 })
  }
  if (typeof url !== "string" || url.length > 2048) {
    return NextResponse.json({ error: "URL must be 2048 characters or fewer" }, { status: 400 })
  }
  if (typeof title !== "string" || title.length > 500) {
    return NextResponse.json({ error: "Title must be 500 characters or fewer" }, { status: 400 })
  }
  if (!/^https?:\/\/.+/.test(url)) {
    return NextResponse.json({ error: "URL must start with http:// or https://" }, { status: 400 })
  }
  const priceNum = parseFloat(price)
  if (isNaN(priceNum) || priceNum <= 0 || priceNum > 999.99) {
    return NextResponse.json({ error: "Price must be between $0.01 and $999.99" }, { status: 400 })
  }

  const existing = await prisma.article.findUnique({
    where: { partnerId_url: { partnerId: partner.id, url } },
  })
  if (existing) {
    return NextResponse.json({ error: "URL already registered" }, { status: 409 })
  }

  const article = await prisma.article.create({
    data: { partnerId: partner.id, url, title, price: priceNum.toFixed(2) },
  })

  return NextResponse.json(
    { articleId: article.id, url: article.url, title: article.title, price: article.price.toFixed(2) },
    { status: 201 }
  )
}
