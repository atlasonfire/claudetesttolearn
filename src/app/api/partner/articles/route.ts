import { NextRequest, NextResponse } from "next/server"
import { prisma } from "@/lib/prisma"
import { getPartnerSession } from "@/lib/session"

export async function GET(request: NextRequest) {
  const session = await getPartnerSession(request)
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
  }

  const articles = await prisma.article.findMany({
    where: { partnerId: session.sub },
    orderBy: { createdAt: "desc" },
    include: { _count: { select: { purchases: true } } },
  })

  return NextResponse.json({
    articles: articles.map((a) => ({
      id: a.id,
      url: a.url,
      title: a.title,
      price: a.price.toFixed(2),
      isActive: a.isActive,
      createdAt: a.createdAt,
      purchaseCount: a._count.purchases,
    })),
  })
}

export async function POST(request: NextRequest) {
  const session = await getPartnerSession(request)
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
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
    where: { partnerId_url: { partnerId: session.sub, url } },
  })
  if (existing) {
    return NextResponse.json({ error: "URL already registered" }, { status: 409 })
  }

  const article = await prisma.article.create({
    data: { partnerId: session.sub, url, title, price: priceNum.toFixed(2) },
  })

  return NextResponse.json(
    {
      article: {
        id: article.id,
        url: article.url,
        title: article.title,
        price: article.price.toFixed(2),
        isActive: article.isActive,
        createdAt: article.createdAt,
      },
    },
    { status: 201 }
  )
}
