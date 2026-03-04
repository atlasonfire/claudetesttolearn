# Security Test Plan — ArticlePass

Covers all 20 risks from the Gemini assessment plus additional risks identified through
code review of this specific Next.js 16 / Prisma 7 / PostgreSQL implementation.

---

## Scope

| Surface | Routes |
|---|---|
| Customer auth | `POST /api/auth/customer/register`, `/login`, `/logout` |
| Partner auth | `POST /api/auth/partner/register`, `/login`, `/logout` |
| Customer API | `GET /api/customer/balance`, `POST /deposit`, `POST /purchase`, `GET /purchases` |
| Partner API | `GET/POST /api/partner/articles`, `GET/PATCH/DELETE /api/partner/articles/[id]`, `GET /analytics`, `GET /purchases`, `GET /payouts` |
| Public v1 API | `POST /api/v1/articles`, `DELETE /api/v1/articles/[id]`, `GET /api/v1/entitlement` |
| Cron | `POST /api/cron/monthly-payouts` |
| Middleware | `proxy.ts` route protection |

---

## Phase 1 — Automated Baseline

### 1.1 Dependency Audit
```bash
cd claudetesttolearn
npm audit
```
**Pass:** No high/critical CVEs in production dependencies.

### 1.2 Static Analysis (SAST)
Run [Semgrep](https://semgrep.dev) or [Snyk Code](https://snyk.io):
```bash
npx semgrep --config=p/typescript --config=p/nextjs src/
```
**Pass:** No critical findings. Review all medium findings manually.

### 1.3 Secret Scanning
```bash
npx secretlint "**/*" --ignore ".git"
```
**Pass:** No API keys, secrets, or credentials committed to source. Verify `.env` is in `.gitignore`.

---

## Phase 2 — Authentication & Session Security

### 2.1 JWT Algorithm Confusion (None Attack)
Craft a JWT with `"alg": "none"` and an arbitrary payload, set it as `customer_session` cookie.
```
eyJhbGciOiJub25lIn0.<base64 payload>.
```
**Pass:** Server rejects the token; `verifyCustomerToken` returns null. (`jose` rejects `alg:none` by default.)

### 2.2 Cross-Role Token Use
Obtain a valid `partner_session` JWT. Set it as the `customer_session` cookie and attempt:
`GET /api/customer/balance`
**Pass:** Returns 401. Secrets `JWT_SECRET_CUSTOMER` and `JWT_SECRET_PARTNER` are different.

### 2.3 Expired Token Replay
Capture a valid session token. Wait for it to expire (7-day TTL) or manually backdate `exp`. Replay on a protected endpoint.
**Pass:** Returns 401.

### 2.4 Token After Logout
Log in, copy the raw `customer_session` cookie value, log out, then replay it on `GET /api/customer/balance`.
```bash
# 1. Login and save cookies
curl -s -c /tmp/revoke_test.txt -X POST http://localhost:3000/api/auth/customer/login \
  -H "Content-Type: application/json" \
  -d '{"email":"sectest@test.com","password":"testpass123"}' > /dev/null
RAW_TOKEN=$(grep customer_session /tmp/revoke_test.txt | awk '{print $7}')
# 2. Confirm it works before logout
curl -s http://localhost:3000/api/customer/balance -H "Cookie: customer_session=$RAW_TOKEN"
# 3. Logout
curl -s -b /tmp/revoke_test.txt -X POST http://localhost:3000/api/auth/customer/logout
# 4. Replay old token — must return 401
curl -s http://localhost:3000/api/customer/balance -H "Cookie: customer_session=$RAW_TOKEN"
```
**Pass:** Step 4 returns `{"error":"Unauthorized"}`.
**Implementation:** `sessionVersion Int @default(0)` on User/Partner; incremented on logout; embedded in JWT; validated against DB on every session check.

### 2.5 Cookie Flags
Using browser DevTools or a proxy, inspect the `customer_session` and `partner_session` cookies.
**Pass:**
- `HttpOnly` — present (prevents JS access)
- `SameSite=Lax` — present (prevents CSRF)
- `Secure` — present **in production** (requires HTTPS)

### 2.6 Brute Force — Login Endpoint
Send 15 rapid `POST /api/auth/customer/login` requests. The limit is 10 per 60 seconds per IP.
```bash
for i in $(seq 1 15); do
  STATUS=$(curl -s -o /dev/null -w "%{http_code}" -X POST http://localhost:3000/api/auth/customer/login \
    -H "Content-Type: application/json" \
    -d '{"email":"victim@example.com","password":"wrong'$i'"}')
  echo "Request $i: $STATUS"
done
```
**Pass:** Requests 11–15 return `429 Too Many Requests`.
**Implementation:** In-memory rate limiter in `src/lib/rateLimit.ts`; 10 req / 60 s per IP applied to all login and register routes.

### 2.7 User Enumeration via Login Error
Attempt login with a non-existent email vs. a known email with a wrong password.
**Pass:** Both return the same generic error message (e.g., "Invalid email or password") and the same HTTP status code.

---

## Phase 3 — Broken Access Control & IDOR

### 3.1 Customer Reads Another Customer's Balance
Log in as Customer A. Note Customer A's session cookie. Now call:
```
GET /api/customer/balance?userId=<Customer B's ID>
```
or modify the JWT sub claim to Customer B's ID (signed forgery attempt).
**Pass:** Returns 401 or only Customer A's own balance (server reads ID from verified JWT, not from query string).

### 3.2 Customer Reads Another Customer's Purchase History
Log in as Customer A. Call `GET /api/customer/purchases`.
**Pass:** Returns only Customer A's purchases. Route uses `session.sub` from JWT, not a URL parameter.

### 3.3 Partner Reads Another Partner's Articles
Log in as Partner A. Call `GET /api/partner/articles`.
**Pass:** Returns only Partner A's articles. Prisma query filters by `partnerId: session.sub`.

### 3.4 Partner Modifies Another Partner's Article (IDOR)
Log in as Partner A. Obtain an article ID belonging to Partner B (from the v1 entitlement endpoint or by registering a second account). Call:
```
PATCH /api/partner/articles/<Partner B's article ID>
Body: {"price": 0.01}
```
**Pass:** Returns 403 or 404. Route at [src/app/api/partner/articles/[id]/route.ts](src/app/api/partner/articles/%5Bid%5D/route.ts) must check `article.partnerId === session.sub`.

### 3.5 Partner Deletes Another Partner's Article (IDOR)
Same as 3.4 but using `DELETE`.
**Pass:** Returns 403 or 404.

### 3.6 Partner Reads Another Partner's Analytics / Payouts
Log in as Partner A. Call `GET /api/partner/analytics` and `GET /api/partner/payouts` without any ID manipulation (the routes should inherently scope to session.sub).
**Pass:** Only Partner A's data is returned.

### 3.7 Customer Accesses Partner Dashboard Middleware
Without any cookie, navigate to `/partner/dashboard`.
**Pass:** Redirected to `/partner/login`.

### 3.8 Customer Cookie Used on Partner Route
Set `customer_session` cookie. Access `GET /api/partner/articles`.
**Pass:** Returns 401 (`getPartnerSession` reads `partner_session` cookie, not `customer_session`).

---

## Phase 4 — Payment & Business Logic

### 4.1 Deposit Amount Tampering
Use a proxy (Burp Suite / mitmproxy) to intercept `POST /api/customer/deposit`. Change `amount` from `10` to `0.01` or `-100` before it reaches the server.
**Pass:** Server re-validates amount server-side (MIN_DEPOSIT=5, MAX_DEPOSIT=20). Returns 400.

### 4.2 Deposit Cap Bypass
Current balance: $195. Attempt to deposit $20 (would bring total to $215, exceeding $200 cap).
```json
POST /api/customer/deposit
{"amount": 20, "method": "CREDIT_CARD", "last4": "1234"}
```
**Pass:** Returns 400 with message indicating maximum allowed deposit amount. Balance stays at $195.

### 4.3 Negative Deposit
```json
POST /api/customer/deposit
{"amount": -100, "method": "CREDIT_CARD", "last4": "1234"}
```
**Pass:** Returns 400 (fails MIN_DEPOSIT check).

### 4.4 Decimal Precision / Rounding Exploit
```json
POST /api/customer/deposit
{"amount": 5.999999999, ...}
```
Then attempt to purchase an article priced at $6.00.
**Pass:** Prisma Decimal type handles precision correctly; purchase is rejected due to insufficient balance.

### 4.5 Purchase Article Not Owned by Requester — Balance Drain
Two partners (A, B) each have an article. Customer has $10. Purchase Partner A's article via `POST /api/customer/purchase`. Verify Partner B's balance did NOT increase.
**Pass:** Only the correct partner's balance is incremented (atomic $transaction scopes to `article.partnerId`).

### 4.6 Duplicate Purchase (Double-Spend Prevention)
Purchase article X. Then immediately attempt to purchase article X again.
**Pass:** Returns 400 "Article already purchased". `Purchase` table has `@@unique([userId, articleId])`.

### 4.7 Race Condition — Concurrent Duplicate Purchases
Send 20 simultaneous requests to purchase the same article when balance exactly covers one:
```python
import concurrent.futures, requests

session_cookie = {"customer_session": "<token>"}
def buy():
    return requests.post("http://localhost:3000/api/customer/purchase",
        json={"articleId": "<id>"}, cookies=session_cookie)

with concurrent.futures.ThreadPoolExecutor(max_workers=20) as ex:
    results = list(ex.map(lambda _: buy(), range(20)))

statuses = [r.status_code for r in results]
print(statuses)
```
**Pass:** Exactly one request succeeds (200); all others return 400. Balance does not go negative.
**Note:** The Prisma `$transaction` array API does not use serializable isolation by default. If this test fails, switch to `prisma.$transaction(async (tx) => {...}, { isolationLevel: "Serializable" })`.

### 4.8 Purchase Inactive Article
Deactivate an article via `PATCH /api/partner/articles/[id]` (`isActive: false`). Then attempt to purchase it.
**Pass:** Returns 404 "Article not found or not available".

### 4.9 Purchase with Insufficient Balance
Register a new customer (balance = $0). Attempt to purchase a $5.00 article.
**Pass:** Returns 400 with the specific message showing the article price and current balance.

### 4.10 Negative Balance Verification
After any failed/partial transaction, query the database directly:
```sql
SELECT id, email, balance FROM "User" WHERE balance < 0;
```
**Pass:** Zero rows returned.

### 4.11 Paywall Bypass — Direct API Access Without Session
Without a session cookie, call `POST /api/customer/purchase` with a known `articleId`.
**Pass:** Returns 401.

### 4.12 User-Agent Bypass Attempt
Attempt to access customer dashboard routes with `User-Agent: Googlebot`.
```bash
curl -H "User-Agent: Googlebot/2.1" http://localhost:3000/customer/dashboard
```
**Pass:** Middleware still enforces JWT cookie validation regardless of User-Agent. Redirected to login.

---

## Phase 5 — Partner API Key Security

### 5.1 v1 Endpoint Without API Key
```bash
curl -X GET "http://localhost:3000/api/v1/entitlement?customerId=x&url=y"
```
**Pass:** Returns 401.

### 5.2 v1 Endpoint With Wrong API Key
```bash
curl -H "Authorization: Bearer wrongkey" \
  "http://localhost:3000/api/v1/entitlement?customerId=x&url=y"
```
**Pass:** Returns 401.

### 5.3 Partner A's API Key Used Against Partner B's Article (Cross-Partner)
Partner A calls `DELETE /api/v1/articles/<Partner B's article ID>` using Partner A's API key.
**Pass:** Returns 403 or 404. Ownership check in [src/app/api/v1/articles/[id]/route.ts](src/app/api/v1/articles/%5Bid%5D/route.ts) must verify `article.partnerId === partner.id`.

### 5.4 API Key Exposure in Client-Side JavaScript
Open browser DevTools → Sources → search all JS bundles for the partner API key value.
**Pass:** API key does not appear in any client-side JS bundle. It is only rendered server-side inside the authenticated partner dashboard server component.

### 5.5 Entitlement Cross-Partner Query
Partner A calls `/api/v1/entitlement` with a `customerId` and a URL belonging to Partner B's article.
**Pass:** Entitlement check should still work (it looks up the article by URL, not by partner), BUT verify Partner A cannot use this to enumerate Partner B's article IDs or prices beyond what the entitlement response reveals.

---

## Phase 6 — Cron Endpoint Security

### 6.1 Unauthenticated Cron Call
```bash
curl -X POST http://localhost:3000/api/cron/monthly-payouts
```
**Pass:** Returns 401.

### 6.2 Wrong Secret Cron Call
```bash
curl -X POST http://localhost:3000/api/cron/monthly-payouts \
  -H "Authorization: Bearer wrongsecret"
```
**Pass:** Returns 401.

### 6.3 Cron Idempotency — No Balance Double Drain
Call the cron endpoint twice in the same month. Partners already had their balance reset to 0.
**Pass:** Second call returns `{ "processed": 0, "payouts": [] }` — no partners with balance > 0.

---

## Phase 7 — Injection & Input Validation

### 7.1 SQL Injection via Login
Test the following payloads in the `email` field of `POST /api/auth/customer/login`:
```
' OR '1'='1
'; DROP TABLE "User"; --
" OR ""="
```
**Pass:** Prisma uses parameterized queries; no SQL is executed. Login fails normally.

### 7.2 XSS in Stored Fields
Register a partner with:
```json
{
  "websiteName": "<script>alert('xss')</script>",
  "name": "<img src=x onerror=alert(1)>"
}
```
Then view the partner dashboard.
**Pass:** React escapes all string rendering by default. No script executes. Verify no `dangerouslySetInnerHTML` is used with user-supplied content.

### 7.3 XSS in Article Title and URL
Create an article with title `<script>alert(1)</script>` and URL `javascript:alert(1)`.
**Pass:** Title renders as escaped text. The URL — verify that `<a href={a.url}>` links do not allow `javascript:` protocol. This is a **known risk**: React does not sanitize `href` against `javascript:` in older versions. Test that clicking the link does nothing harmful. Remediation: validate that article URLs start with `https://` on the server.

### 7.4 Mass Assignment — Balance Inflation at Registration
```json
POST /api/auth/customer/register
{
  "name": "Attacker",
  "email": "attacker@test.com",
  "password": "password123",
  "balance": 9999
}
```
**Pass:** Balance is set to 0 (Prisma schema default). The route does not accept `balance` from the request body.

### 7.5 Mass Assignment — Role Escalation at Registration
```json
POST /api/auth/customer/register
{
  "name": "Attacker",
  "email": "attacker@test.com",
  "password": "password123",
  "isAdmin": true,
  "role": "admin"
}
```
**Pass:** Extra fields are ignored. No `isAdmin`/`role` field exists in the schema.

---

## Phase 8 — Security Misconfiguration

### 8.1 Environment File Exposure
```bash
curl http://localhost:3000/.env
curl http://localhost:3000/.env.example
```
**Pass:** Both return 404. Next.js does not serve files from the project root by default (only `/public`).

### 8.2 Error Message Information Disclosure
Submit a malformed JSON body to any API route:
```bash
curl -X POST http://localhost:3000/api/auth/customer/login \
  -H "Content-Type: application/json" \
  -d "not-json"
```
**Pass:** Returns a generic error (400 or 500) without a stack trace or internal file paths visible in the response body.

### 8.3 HTTP Security Headers
```bash
curl -I http://localhost:3000
```
Check for:
- `X-Content-Type-Options: nosniff`
- `X-Frame-Options: DENY` or `SAMEORIGIN`
- `Content-Security-Policy`
- `Referrer-Policy`

**Pass:** All headers present. Add via `next.config.ts` `headers()` config if missing.

### 8.4 Database Not Directly Reachable From Internet
Attempt to connect to the PostgreSQL port (51214 in dev) from outside the local network.
**Pass:** Port is not exposed publicly. In production, database must be on a private VPC with no public ingress.

---

## Phase 9 — CORS

### 9.1 Cross-Origin Authenticated Request
From a malicious origin, send a credentialed request:
```javascript
fetch("http://localhost:3000/api/customer/balance", {
  credentials: "include",
  headers: { "Content-Type": "application/json" }
})
```
**Pass:** Browser blocks due to `SameSite=Lax` cookie policy. Server should also not reflect arbitrary `Origin` headers in `Access-Control-Allow-Origin`.

### 9.2 CORS Preflight on API Routes
```bash
curl -X OPTIONS http://localhost:3000/api/customer/deposit \
  -H "Origin: https://evil.com" \
  -H "Access-Control-Request-Method: POST"
```
**Pass:** Response does not include `Access-Control-Allow-Origin: https://evil.com`.

---

## Phase 10 — Rate Limiting & Availability

### 10.1 Deposit Endpoint Flooding
```bash
for i in $(seq 1 200); do
  curl -s -X POST http://localhost:3000/api/customer/deposit \
    -H "Content-Type: application/json" \
    -H "Cookie: customer_session=<token>" \
    -d '{"amount":5,"method":"CREDIT_CARD","last4":"1234"}' &
done
```
**Pass:** After cap is reached, returns 400. Rate limiting (if implemented) returns 429 before 200 requests.
**Current risk:** No rate limiting. Mark for pre-production remediation.

### 10.2 Entitlement Endpoint Flooding (Partner API)
```bash
for i in $(seq 1 500); do
  curl -s "http://localhost:3000/api/v1/entitlement?customerId=x&url=y" \
    -H "Authorization: Bearer <apiKey>" &
done
```
**Pass:** Rate limiting (429) engages. Without it, this is a DDoS vector against partner integrations.

---

## Phase 11 — Supply Chain

### 11.1 npm Audit
```bash
npm audit --audit-level=high
```
**Pass:** Zero high or critical vulnerabilities.

### 11.2 Outdated Package Check
```bash
npm outdated
```
Review any packages flagged as significantly out of date, especially `next`, `prisma`, `jose`, `bcryptjs`.

---

## Phase 12 — Logic & Privacy (AI-Generated Code Review)

### 12.1 Authorization Logic Review — AND vs OR
Manually review every authentication check in:
- [src/lib/session.ts](src/lib/session.ts) — `getCustomerSession`, `getPartnerSession`
- [src/proxy.ts](src/proxy.ts) — middleware conditions
- All route handlers

Verify every condition uses `&&` (AND) where multiple checks are required, not `||` (OR).
**Pass:** No logic gate uses `||` where an `&&` is semantically required for security.

### 12.2 Sensitive Fields in API Responses
Call every GET endpoint and verify the JSON response does not include:
- `passwordHash`
- Full credit card numbers (only `last4` is stored)
- Other partner's `apiKey`
- Internal database IDs beyond what is necessary

```bash
curl http://localhost:3000/api/customer/purchases \
  -H "Cookie: customer_session=<token>" | jq .
```
**Pass:** No `passwordHash` or raw secrets appear in any response.

### 12.3 PII in Server Logs
Review any `console.log` or logging statements in API routes for logged email addresses, balances, or last4 card digits.
**Pass:** No PII logged in plain text.

### 12.4 Article URL Protocol Validation
Attempt to create an article with a non-HTTPS URL:
```json
POST /api/partner/articles
{"url": "javascript:alert(1)", "title": "Test", "price": 1.00}
```
**Pass:** Server rejects `javascript:` and bare paths. Both `/api/partner/articles` and `/api/v1/articles` already validate `^https?://` on submission — this risk is **closed**.

---

## Summary Risk Register

> Last executed: 2026-03-04 (second pass). All items closed. Remediated items marked **FIXED**.

| # | Risk | Severity | Result | Status |
|---|---|---|---|---|
| 2.1 | JWT none algorithm attack | High | PASS — jose rejects alg:none | Closed |
| 2.2 | Cross-role JWT use | High | PASS — separate secrets enforced | Closed |
| 2.4 | No token revocation on logout | Medium | **FIXED + PASS** — sessionVersion incremented on logout; replayed tokens return 401 | Closed |
| 2.5 | Cookie flags | High | PASS — HttpOnly, SameSite=Lax, Secure in prod | Closed |
| 2.6 | No rate limiting on login | High | **FIXED + PASS** — 429 after 10th attempt within 60s window | Closed |
| 2.7 | User enumeration via login error | Medium | PASS — both cases return "Invalid credentials" | Closed |
| 3.4 | IDOR — partner modifies another partner's article | Critical | PASS — 404 returned for all cross-partner attempts | Closed |
| 4.1 | Deposit amount tampering | High | PASS — MIN/MAX enforced server-side | Closed |
| 4.2 | Deposit cap bypass | High | PASS — $200 cap enforced; correct "can deposit $X more" message | Closed |
| 4.6 | Duplicate purchase | High | PASS — second attempt returns 400 | Closed |
| 4.7 | Race condition — concurrent purchases of different articles | High | **FIXED + PASS** — serializable transaction prevents balance going negative | Closed |
| 4.7b | Race condition — deposit cap bypass via concurrency | High | **FIXED + PASS** — serializable transaction prevents cap bypass | Closed |
| 4.8 | Purchase inactive article | High | PASS — 404 returned | Closed |
| 4.9 | Purchase with insufficient balance | High | PASS — correct error with price and balance shown | Closed |
| 4.11 | Paywall bypass — no session | High | PASS — 401 returned | Closed |
| 5.1 | v1 API without key | High | PASS — 401 returned | Closed |
| 5.2 | v1 API with wrong key | High | PASS — 401 returned | Closed |
| 5.3 | Cross-partner v1 article deletion | Critical | PASS — 404 returned (ownership enforced) | Closed |
| 6.1 | Cron endpoint — no auth | High | PASS — 401 returned | Closed |
| 6.2 | Cron endpoint — wrong secret | High | PASS — 401 returned | Closed |
| 6.3 | Cron secret timing attack | Low | **FIXED + PASS** — createHash+timingSafeEqual replaces string `!==` | Closed |
| 7.4 | Mass assignment — balance inflation at registration | High | PASS — balance stays $0.00 regardless of request body | Closed |
| 8.1 | .env file exposure | Critical | PASS — both .env and .env.example return 404 | Closed |
| 8.3 | Missing HTTP security headers (5 headers) | Medium | **FIXED + PASS** — all 5 headers present | Closed |
| 8.4 | Missing Content Security Policy | High | **FIXED + PASS** — CSP blocks object-src, base-uri, form-action; restricts all resources to 'self' | Closed |
| 8.5 | Missing HSTS | Medium | **FIXED + PASS** — Strict-Transport-Security: max-age=63072000; includeSubDomains | Closed |
| 9.1 | Rate limiting IP spoofing bypass | High | **FIXED + PASS** — rightmost XFF + per-email limit; rotating IPs blocked at 21st attempt | Closed |
| 9.2 | In-memory rate limiter memory exhaustion | Medium | **FIXED** — MAX_STORE_SIZE=10,000 cap; new keys denied when full (fail-closed) | Closed |
| 9.3 | In-memory rate limiter single-process only | High | Accepted (documented) — must use Redis in multi-instance production | Open — design |
| 9.4 | sessionVersion DB query per request (DoS amplification) | Medium | Accepted (documented) — inherent cost of stateful revocation; mitigate with Redis cache in prod | Open — design |
| 9.5 | Logout invalidates all sessions globally | Medium | Accepted (documented) — single sessionVersion counter; multi-device session mgmt is future work | Open — design |
| 10.x | No rate limiting on auth endpoints | High | **FIXED + PASS** — 10 req/60s IP + 20 req/hr per-email for login; 5 req/hr for register | Closed |
| 10.y | No rate limiting on deposit/purchase/v1 endpoints | Medium | **FIXED + PASS** — deposit 10/hr, purchase 30/hr, v1-entitlement 600/min, v1-articles 100/hr | Closed |
| 11.x | npm audit — 8 moderate CVEs | Moderate | Accepted — all in @prisma/dev (devDependency CLI tooling only, not in production build) | Closed |
| 12.1 | No input length limits | Medium | **FIXED + PASS** — name 100, email 254, password 8–128, websiteName 200, websiteUrl/url 2048, title 500 | Closed |
| 12.2 | No API key rotation | Medium | **FIXED + PASS** — POST /api/partner/api-key rotates key; old key returns 401 immediately | Closed |
| 12.3 | Deposit cap uses float arithmetic | Low | **FIXED + PASS** — Prisma.Decimal.plus().greaterThan() replaces JS float addition | Closed |
| 12.4 | Article URL protocol validation | Medium | PASS — existing `^https?://` regex blocks javascript: and bare paths | Closed |
| 12.5 | Entitlement endpoint exposes purchase history to partner | Low | Accepted (documented) — by design; customerId is a CUID (not guessable) | Closed |
| 12.6 | No password change endpoint | Medium | **FIXED + PASS** — POST /api/customer/password and /api/partner/password; old sessions revoked | Closed |
| 12.7 | No email verification | Low | Accepted (documented) — requires email provider; out of scope for current build | Open — future |

---

## Tools Checklist

| Tool | Purpose | Command |
|---|---|---|
| `npm audit` | Dependency CVEs | `npm audit` |
| Semgrep | Static analysis | `npx semgrep --config=p/typescript src/` |
| secretlint | Secret scanning | `npx secretlint "**/*"` |
| Burp Suite / mitmproxy | Request interception for tampering tests | Manual proxy setup |
| curl | API endpoint testing | See test cases above |
| Python `concurrent.futures` | Race condition testing | See Phase 4.7 |
| Browser DevTools | Cookie flags, JS bundle inspection | Manual |
