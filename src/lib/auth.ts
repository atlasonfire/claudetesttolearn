import { SignJWT, jwtVerify } from "jose"
import type { CustomerJWTPayload, PartnerJWTPayload } from "@/types"

function getCustomerSecret() {
  const secret = process.env.JWT_SECRET_CUSTOMER
  if (!secret) throw new Error("JWT_SECRET_CUSTOMER is not set")
  return new TextEncoder().encode(secret)
}

function getPartnerSecret() {
  const secret = process.env.JWT_SECRET_PARTNER
  if (!secret) throw new Error("JWT_SECRET_PARTNER is not set")
  return new TextEncoder().encode(secret)
}

export async function signCustomerToken(payload: CustomerJWTPayload): Promise<string> {
  return new SignJWT(payload as unknown as Record<string, unknown>)
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime("7d")
    .sign(getCustomerSecret())
}

export async function verifyCustomerToken(token: string): Promise<CustomerJWTPayload | null> {
  try {
    const { payload } = await jwtVerify(token, getCustomerSecret())
    return payload as unknown as CustomerJWTPayload
  } catch {
    return null
  }
}

export async function signPartnerToken(payload: PartnerJWTPayload): Promise<string> {
  return new SignJWT(payload as unknown as Record<string, unknown>)
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime("7d")
    .sign(getPartnerSecret())
}

export async function verifyPartnerToken(token: string): Promise<PartnerJWTPayload | null> {
  try {
    const { payload } = await jwtVerify(token, getPartnerSecret())
    return payload as unknown as PartnerJWTPayload
  } catch {
    return null
  }
}
