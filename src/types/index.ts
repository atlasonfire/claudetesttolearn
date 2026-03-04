export interface CustomerJWTPayload {
  sub: string
  email: string
  name: string
  sessionVersion: number
  iat?: number
  exp?: number
}

export interface PartnerJWTPayload {
  sub: string
  email: string
  name: string
  websiteName: string
  sessionVersion: number
  iat?: number
  exp?: number
}
