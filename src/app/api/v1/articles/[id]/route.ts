import { NextRequest, NextResponse } from "next/server"
import { prisma } from "@/lib/prisma"

async function getPartnerFromApiKey(request: NextRequest) {
  const authHeader = request.headers.get("Authorization")
  const apiKey = authHeader?.replace("Bearer ", "").trim()
  if (!apiKey) return null
  return prisma.partner.findUnique({ where: { apiKey } })
}

export async function DELETE(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const partner = await getPartnerFromApiKey(request)
  if (!partner) {
    return NextResponse.json({ error: "Invalid or missing API key" }, { status: 401 })
  }

  const { id } = await params
  const article = await prisma.article.findFirst({
    where: { id, partnerId: partner.id },
  })
  if (!article) {
    return NextResponse.json({ error: "Article not found" }, { status: 404 })
  }

  await prisma.article.update({ where: { id }, data: { isActive: false } })
  return NextResponse.json({ success: true })
}
