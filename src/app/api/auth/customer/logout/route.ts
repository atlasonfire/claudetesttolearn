import { NextRequest, NextResponse } from "next/server"
import { cookies } from "next/headers"
import { prisma } from "@/lib/prisma"
import { COOKIE_CUSTOMER } from "@/lib/constants"
import { verifyCustomerToken } from "@/lib/auth"

export async function POST(request: NextRequest) {
  const token = request.cookies.get(COOKIE_CUSTOMER)?.value

  if (token) {
    const payload = await verifyCustomerToken(token)
    if (payload?.sub) {
      // Increment sessionVersion so any replayed tokens are rejected
      await prisma.user.update({
        where: { id: payload.sub },
        data: { sessionVersion: { increment: 1 } },
      })
    }
  }

  const cookieStore = await cookies()
  cookieStore.delete(COOKIE_CUSTOMER)
  return NextResponse.json({ success: true })
}
