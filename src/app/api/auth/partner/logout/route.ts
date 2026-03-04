import { NextRequest, NextResponse } from "next/server"
import { cookies } from "next/headers"
import { prisma } from "@/lib/prisma"
import { COOKIE_PARTNER } from "@/lib/constants"
import { verifyPartnerToken } from "@/lib/auth"

export async function POST(request: NextRequest) {
  const token = request.cookies.get(COOKIE_PARTNER)?.value

  if (token) {
    const payload = await verifyPartnerToken(token)
    if (payload?.sub) {
      // Increment sessionVersion so any replayed tokens are rejected
      await prisma.partner.update({
        where: { id: payload.sub },
        data: { sessionVersion: { increment: 1 } },
      })
    }
  }

  const cookieStore = await cookies()
  cookieStore.delete(COOKIE_PARTNER)
  return NextResponse.json({ success: true })
}
