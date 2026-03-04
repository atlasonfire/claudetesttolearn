import { NextRequest, NextResponse } from "next/server"
import { randomUUID } from "crypto"
import { prisma } from "@/lib/prisma"
import { getPartnerSession } from "@/lib/session"

/**
 * POST /api/partner/api-key
 * Rotates the authenticated partner's API key, invalidating the old one immediately.
 * Any partner integrations using the old key must be updated to the new value.
 */
export async function POST(request: NextRequest) {
  const session = await getPartnerSession(request)
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
  }

  const newApiKey = randomUUID()
  await prisma.partner.update({
    where: { id: session.sub },
    data: { apiKey: newApiKey },
  })

  return NextResponse.json({ apiKey: newApiKey })
}
