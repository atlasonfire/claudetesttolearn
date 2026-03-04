// In-memory rate limiter.
// Suitable for single-instance deployments. For multi-instance production, replace
// the store with a Redis-backed implementation (e.g. @upstash/ratelimit).

interface Entry {
  count: number
  resetAt: number
}

const store = new Map<string, Entry>()

// Hard cap to prevent memory exhaustion from unique-key flooding attacks.
// When the store is full new keys are denied immediately (fail-closed).
const MAX_STORE_SIZE = 10_000

// Purge expired entries every 5 minutes to reclaim memory
setInterval(() => {
  const now = Date.now()
  for (const [key, entry] of store.entries()) {
    if (now > entry.resetAt) store.delete(key)
  }
}, 5 * 60 * 1000)

/**
 * Check and record a rate-limit hit.
 * @param key      Unique identifier (e.g. IP address or user ID)
 * @param max      Maximum allowed requests in the window
 * @param windowMs Window duration in milliseconds
 * @returns `{ allowed: boolean, retryAfterMs: number }`
 */
export function rateLimit(
  key: string,
  max: number,
  windowMs: number
): { allowed: boolean; retryAfterMs: number } {
  const now = Date.now()
  const entry = store.get(key)

  if (!entry || now > entry.resetAt) {
    // Deny if the store is at capacity — prevents memory exhaustion DoS
    if (!entry && store.size >= MAX_STORE_SIZE) {
      return { allowed: false, retryAfterMs: windowMs }
    }
    store.set(key, { count: 1, resetAt: now + windowMs })
    return { allowed: true, retryAfterMs: 0 }
  }

  if (entry.count >= max) {
    return { allowed: false, retryAfterMs: entry.resetAt - now }
  }

  entry.count++
  return { allowed: true, retryAfterMs: 0 }
}

/**
 * Extract the real client IP from a Next.js request.
 *
 * Priority:
 *  1. `x-real-ip` — set by a trusted upstream proxy (nginx/Vercel), not
 *     attacker-controllable.
 *  2. Rightmost entry of `x-forwarded-for` — the IP appended by the closest
 *     trusted proxy. Attackers can prepend fake IPs to the list but cannot
 *     forge the entry added by the proxy.
 *  3. "unknown" — direct connection with no proxy headers (dev mode).
 *
 * NOTE: In production, ensure your reverse proxy sets `x-real-ip` (nginx:
 * `proxy_set_header X-Real-IP $remote_addr;`). Without a trusted proxy,
 * all three sources are attacker-controlled and rate limiting by IP alone
 * cannot be fully trusted — complement with per-account limits.
 */
export function getClientIp(request: Request): string {
  // Prefer x-real-ip — set by the trusted proxy from the actual socket address
  const xRealIp = request.headers.get("x-real-ip")
  if (xRealIp?.trim()) return xRealIp.trim()

  // Fall back to rightmost x-forwarded-for entry (proxy-appended, harder to spoof)
  const forwarded = request.headers.get("x-forwarded-for")
  if (forwarded) {
    const ips = forwarded.split(",").map((s) => s.trim()).filter(Boolean)
    if (ips.length > 0) return ips[ips.length - 1]
  }

  return "unknown"
}
