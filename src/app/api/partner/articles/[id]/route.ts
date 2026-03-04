import { NextRequest, NextResponse } from "next/server"
import { prisma } from "@/lib/prisma"
import { getPartnerSession } from "@/lib/session"

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const session = await getPartnerSession(request)
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
  }

  const { id } = await params
  const article = await prisma.article.findFirst({
    where: { id, partnerId: session.sub },
    include: { _count: { select: { purchases: true } } },
  })
  if (!article) {
    return NextResponse.json({ error: "Article not found" }, { status: 404 })
  }

  return NextResponse.json({
    article: {
      id: article.id,
      url: article.url,
      title: article.title,
      price: article.price.toFixed(2),
      isActive: article.isActive,
      createdAt: article.createdAt,
      purchaseCount: article._count.purchases,
    },
  })
}

export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const session = await getPartnerSession(request)
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
  }

  const { id } = await params
  const body = await request.json()
  const { title, price, isActive } = body

  const existing = await prisma.article.findFirst({ where: { id, partnerId: session.sub } })
  if (!existing) {
    return NextResponse.json({ error: "Article not found" }, { status: 404 })
  }

  const updateData: { title?: string; price?: string; isActive?: boolean } = {}
  if (title !== undefined) updateData.title = title
  if (price !== undefined) {
    const priceNum = parseFloat(price)
    if (isNaN(priceNum) || priceNum <= 0 || priceNum > 999.99) {
      return NextResponse.json({ error: "Price must be between $0.01 and $999.99" }, { status: 400 })
    }
    updateData.price = priceNum.toFixed(2)
  }
  if (isActive !== undefined) updateData.isActive = isActive

  const article = await prisma.article.update({ where: { id }, data: updateData })

  return NextResponse.json({
    article: {
      id: article.id,
      url: article.url,
      title: article.title,
      price: article.price.toFixed(2),
      isActive: article.isActive,
      updatedAt: article.updatedAt,
    },
  })
}

export async function DELETE(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const session = await getPartnerSession(request)
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
  }

  const { id } = await params
  const existing = await prisma.article.findFirst({ where: { id, partnerId: session.sub } })
  if (!existing) {
    return NextResponse.json({ error: "Article not found" }, { status: 404 })
  }

  await prisma.article.update({ where: { id }, data: { isActive: false } })
  return NextResponse.json({ success: true })
}
