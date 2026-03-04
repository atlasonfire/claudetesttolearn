import { NextRequest } from "next/server"
import { verifyCustomerToken, verifyPartnerToken } from "./auth"
import { COOKIE_CUSTOMER, COOKIE_PARTNER } from "./constants"
import { prisma } from "./prisma"
import type { CustomerJWTPayload, PartnerJWTPayload } from "@/types"

export async function getCustomerSession(
  request: NextRequest
): Promise<CustomerJWTPayload | null> {
  const token = request.cookies.get(COOKIE_CUSTOMER)?.value
  if (!token) return null

  const payload = await verifyCustomerToken(token)
  if (!payload) return null

  // Validate sessionVersion against DB to support logout revocation.
  // Any token issued before the last logout will have a stale version and be rejected.
  const user = await prisma.user.findUnique({
    where: { id: payload.sub },
    select: { sessionVersion: true },
  })
  if (!user || user.sessionVersion !== payload.sessionVersion) return null

  return payload
}

export async function getPartnerSession(
  request: NextRequest
): Promise<PartnerJWTPayload | null> {
  const token = request.cookies.get(COOKIE_PARTNER)?.value
  if (!token) return null

  const payload = await verifyPartnerToken(token)
  if (!payload) return null

  // Validate sessionVersion against DB to support logout revocation.
  const partner = await prisma.partner.findUnique({
    where: { id: payload.sub },
    select: { sessionVersion: true },
  })
  if (!partner || partner.sessionVersion !== payload.sessionVersion) return null

  return payload
}
