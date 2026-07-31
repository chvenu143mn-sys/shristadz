# TRD-006 — Security Architecture

| Field | Value |
|---|---|
| Document ID | TRD-006 |
| Title | Security Architecture — Shristy Video-First Product Discovery Platform |
| Status | Draft for Review |
| Version | 1.0 |
| Owner | Security Engineering / Backend Engineering |
| Last Updated | 2026-07-25 |
| Classification | Internal — Engineering |
| Related Docs | TRD-001 System Architecture, TRD-003 Backend Architecture, TRD-005 API Specification, TRD-007 DevOps & Infrastructure |

---

## 1. Purpose

This document specifies the security architecture for the Shristy platform. It covers authentication, authorization, token management, input validation, secrets management, transport security, data protection, vulnerability management, incident response, and GDPR/privacy compliance.

Requirements use RFC 2119 keywords: **MUST**, **SHALL**, **SHOULD**, **MAY**.

---

## 2. Current State Assessment

### 2.1 Phase 1 Security Posture

| Aspect | Current State | Risk |
|--------|---------------|------|
| Auth | NextAuth credentials provider, JWT sessions, bcrypt password hashing | Functional but no refresh token rotation, no MFA |
| Transport | HTTP in dev, HTTPS in production (Vercel) | OK for dev; production needs HSTS |
| Secrets | `.env` file (not committed) | OK for dev; production needs secrets manager |
| Input Validation | Client-side only (form validation) | HIGH — no server-side validation |
| Rate Limiting | None | HIGH — brute-force and abuse vectors open |
| CORS | Permissive (Next.js default) | MEDIUM — needs lockdown for production |
| SQL Injection | Low risk (Prisma parameterized queries) | OK |
| XSS | React auto-escaping, but `dangerouslySetInnerHTML` in CMS | MEDIUM — CMS content needs sanitization |
| CSRF | NextAuth JWT in cookie (SameSite=Lax) | LOW — but refresh token needs SameSite=Strict |
| File Upload | No upload implemented yet | N/A — must be designed before implementation |
| Audit Logging | Not implemented | HIGH — no traceability for admin actions |

### 2.2 Threat Surface

```
┌──────────────────────────────────────────────────────────────┐
│                      Threat Surface                           │
│                                                              │
│  ┌─────────────┐  ┌─────────────┐  ┌─────────────┐          │
│  │  Web Client  │  │  API Server  │  │  Database   │          │
│  │              │  │              │  │             │          │
│  │ • XSS        │  │ • Injection  │  │ • SQL Inject│          │
│  │ • CSRF       │  │ • Auth bypass│  │ • Data leak │          │
│  │ • Token theft│  │ • SSRF       │  │ • Privilege │          │
│  │ • Clickjack  │  │ • DoS        │  │   escalation│          │
│  └─────────────┘  └─────────────┘  └─────────────┘          │
│                                                              │
│  ┌─────────────┐  ┌─────────────┐  ┌─────────────┐          │
│  │  File Upload │  │  Third-Party │  │  Infrastructure│       │
│  │              │  │  Services    │  │              │          │
│  │ • Malicious  │  │ • OAuth      │  │ • Secret leak│          │
│  │   file       │  │   compromise │  │ • DDOS       │          │
│  │ • Path travers│  │ • Supply chain│  │ • Misconfig  │         │
│  │ • Virus      │  │              │  │ • Unpatched  │          │
│  └─────────────┘  └─────────────┘  └─────────────┘          │
└──────────────────────────────────────────────────────────────┘
```

---

## 3. Security Principles

1. **Defense in Depth** — Multiple layers of security; no single point of failure
2. **Least Privilege** — Every component, user, and service has the minimum access required
3. **Fail Secure** — On error, systems default to denying access, not granting it
4. **Zero Trust** — Every request is authenticated and authorized, regardless of source
5. **Audit Everything** — All security-relevant actions are logged and traceable
6. **Privacy by Design** — Data minimization, purpose limitation, user consent
7. **Secure by Default** — Security settings are secure out of the box; relaxation requires explicit action

---

## 4. Authentication Architecture

### 4.1 Authentication Flow Overview

```
┌─────────┐          ┌──────────┐          ┌──────────┐          ┌─────────┐
│  Client  │          │  Next.js  │          │  NestJS  │          │ Postgres│
│          │          │  (BFF)    │          │  API     │          │  + Redis│
└────┬─────┘          └────┬─────┘          └────┬─────┘          └────┬────┘
     │                     │                     │                     │
     │ 1. POST /auth/login │                     │                     │
     │  (email, password)  │                     │                     │
     ├────────────────────>│                     │                     │
     │                     │ 2. Forward          │                     │
     │                     ├────────────────────>│                     │
     │                     │                     │ 3. Verify password  │
     │                     │                     ├────────────────────>│
     │                     │                     │<────────────────────┤
     │                     │                     │ 4. User record      │
     │                     │                     │                     │
     │                     │                     │ 5. Create session   │
     │                     │                     ├────────────────────>│
     │                     │                     │                     │
     │                     │                     │ 6. Issue JWT access │
     │                     │                     │    + refresh token  │
     │                     │<────────────────────┤                     │
     │                     │                     │                     │
     │ 7. Set refresh cookie                   │                     │
     │    Return access token                   │                     │
     │<────────────────────┤                     │                     │
     │                     │                     │                     │
```

### 4.2 Password Security

| Requirement | Value | Rationale |
|-------------|-------|-----------|
| Hashing algorithm | bcrypt | Proven, widely supported |
| Cost factor | 12 (production) / 10 (dev) | ~250ms hash time at cost 12 |
| Min password length | 8 characters | Balance usability/security |
| Max password length | 72 characters | bcrypt limit |
| Required complexity | At least 1 letter + 1 number | Prevent trivial passwords |
| Breach check | HaveIBeenPwned API (k-anonymity) | Reject known-breached passwords |
| Password storage | `password_hash` column (never plaintext) | |
| Password in logs | NEVER | |

**Breach Check Implementation:**

```typescript
async function isPasswordBreached(password: string): Promise<boolean> {
  const hash = crypto.createHash("sha1").update(password).digest("hex").toUpperCase();
  const prefix = hash.substring(0, 5);
  const suffix = hash.substring(5);

  const response = await fetch(`https://api.pwnedpasswords.com/range/${prefix}`);
  const lines = await response.text();

  return lines.includes(`${suffix}:`);
}
```

- Uses k-anonymity: only sends first 5 chars of SHA-1 hash — full password never leaves the server
- If password appears in breach database with count > 0, reject with `VALIDATION_ERROR`

### 4.3 JWT Access Token

| Property | Value |
|----------|-------|
| Algorithm | HS256 (dev) / RS256 (prod) |
| Signing key | 256-bit random secret (dev) / RSA key pair (prod) |
| TTL | 15 minutes |
| Claims | `sub`, `email`, `username`, `role`, `sessionId`, `iat`, `exp`, `iss`, `aud` |
| Storage | Client memory (not localStorage, not cookie) |
| Transmission | `Authorization: Bearer <token>` header |

**Why not localStorage?** localStorage is accessible to any JavaScript running on the page, making it vulnerable to XSS token theft. The access token is kept in memory (React state/context) and sent via Authorization header.

**Why not HTTP-only cookie for access token?** The access token needs to be sent to the NestJS API (different origin in production). Cookies require `SameSite=None; Secure` for cross-origin, which weakens CSRF protection. Using the Authorization header avoids CSRF entirely.

### 4.4 Refresh Token

| Property | Value |
|----------|-------|
| Type | Opaque random token (not JWT) |
| Length | 48 bytes (base64url encoded = 64 chars) |
| TTL | 30 days |
| Storage | HTTP-only, Secure, SameSite=Strict cookie |
| Rotation | Every use — old token invalidated, new token issued |
| Revocation | Stored in database (hashed) — can be revoked |

**Refresh Token Rotation:**

```
1. Client sends refresh token (cookie)
2. Server hashes token and looks up in sessions table
3. If found:
   a. Delete old refresh token (invalidate)
   b. Create new session with new refresh token
   c. Issue new access token
   d. Set new refresh token cookie
4. If not found (already rotated or revoked):
   a. REVOKE ALL SESSIONS for this user (token theft detection)
   b. Return 401 — client must re-authenticate
```

**Token Theft Detection:** If a refresh token is used twice, it means either (a) a race condition in the client (unlikely with proper implementation) or (b) an attacker has stolen the token and is using it alongside the legitimate user. Revoking all sessions forces the legitimate user to re-authenticate, kicking out the attacker.

### 4.5 Session Management

| Property | Value |
|----------|-------|
| Max concurrent sessions | 5 per user |
| Session expiry | 30 days (sliding — refreshed on each token refresh) |
| Session revocation | DELETE from sessions table → JWT still valid until expiry (15 min max) |
| Global logout | DELETE all sessions for user → all refresh tokens invalid |
| Session info stored | `session_token` (hashed), `user_id`, `expires`, `user_agent`, `ip_address` |

**Session Revocation Flow:**

```
User clicks "Logout All Devices"
    │
    ▼
DELETE FROM sessions WHERE user_id = ?
    │
    ▼
All refresh tokens are now invalid
    │
    ▼
Access tokens remain valid for max 15 minutes (until expiry)
    │
    ▼
After 15 min, attacker is fully locked out
```

To reduce the 15-minute window, the JWT can include a `sessionVersion` claim. When sessions are revoked, the user's `sessionVersion` is incremented. The JWT guard checks if the token's `sessionVersion` matches the user's current version — if not, reject. This reduces the revocation window to the time it takes for Redis to propagate the version change (seconds).

### 4.6 OAuth (Future)

| Provider | Scope | Use Case |
|----------|-------|----------|
| Google | `openid email profile` | Sign up / login with Google |

- OAuth flow: Authorization Code with PKCE
- On first OAuth login: create User with no password, link Account record
- On subsequent logins: find User by Account.provider + Account.providerAccountId

---

## 5. Authorization Architecture

### 5.1 Role Hierarchy

```
SUPER_ADMIN (highest)
    │
    ├── ADMIN
    │     │
    │     ├── MODERATOR
    │     │
    │     └── (CREATOR / BRAND / USER)
    │
    └── (all roles below)
```

- Roles are hierarchical: a higher role inherits all permissions of lower roles
- `SUPER_ADMIN` can do everything, including managing other admins
- `ADMIN` can manage users, content, and settings but cannot create other admins
- `MODERATOR` can review reports and moderate content but cannot manage users
- `CREATOR` and `BRAND` can upload videos and manage their own content
- `USER` can consume content and engage (like, comment, follow)

### 5.2 Permission Model

Permissions are derived from roles, not stored individually. The `role` field on the User model determines all permissions.

**Guard Implementation:**

```typescript
// roles.guard.ts

@Injectable()
export class RolesGuard implements CanActivate {
  constructor(private reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    const requiredRoles = this.reflector.get<UserRole[]>("roles", context.getHandler());
    if (!requiredRoles) return true;

    const request = context.switchToHttp().getRequest();
    const user = request.user as JwtPayload;

    return this.hasRole(user.role, requiredRoles);
  }

  private hasRole(userRole: UserRole, requiredRoles: UserRole[]): boolean {
    const hierarchy: Record<UserRole, number> = {
      USER: 0,
      CREATOR: 1,
      BRAND: 1,
      MODERATOR: 2,
      ADMIN: 3,
      SUPER_ADMIN: 4,
    };

    return requiredRoles.some(role => hierarchy[userRole] >= hierarchy[role]);
  }
}
```

### 5.3 Resource-Level Authorization

Beyond role checks, the API MUST verify ownership:

| Resource | Who Can Access | Check |
|----------|---------------|-------|
| Own profile | Owner | `userId === request.user.sub` |
| Other profiles | Everyone | Public fields only |
| Own video | Owner + Admin+ | `video.creatorId === request.user.sub` OR role ≥ ADMIN |
| Own comment | Author + Video owner + Mod+ | `comment.userId === request.user.sub` OR `video.creatorId === request.user.sub` OR role ≥ MODERATOR |
| Notifications | Owner only | `notification.userId === request.user.sub` |
| Audit logs | Admin+ | Role check only |

**Pattern:**

```typescript
@Patch(":id")
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles("CREATOR", "ADMIN")
async updateVideo(@Param("id") id: string, @Body() dto: UpdateVideoDto, @Req() req: Request) {
  const video = await this.videoService.findById(id);
  if (!video) throw new NotFoundException();

  const isOwner = video.creatorId === req.user.sub;
  const isAdmin = req.user.role === "ADMIN" || req.user.role === "SUPER_ADMIN";

  if (!isOwner && !isAdmin) {
    throw new ForbiddenException();
  }

  return this.videoService.update(id, dto);
}
```

---

## 6. Input Validation

### 6.1 Validation Strategy

- **Every** request body, query parameter, and path parameter MUST be validated
- Validation uses Zod schemas (same library as frontend for consistency)
- Unknown fields in request bodies MUST be rejected (strict parsing)
- Validation happens in a global `ZodValidationPipe` before the controller handler runs

### 6.2 Validation Rules by Type

| Input Type | Rule | Example |
|------------|------|---------|
| String | Max length, allowed charset | `z.string().max(200)` |
| Email | RFC 5322 format, lowercase | `z.string().email().toLowerCase()` |
| URL | Must be valid URL, must be http/https | `z.string().url().refine(u => u.startsWith("http"))` |
| Integer | Min/max range | `z.number().int().min(1).max(50)` |
| Boolean | Must be true/false | `z.boolean()` |
| Enum | Must be one of allowed values | `z.enum(["REVIEW", "TUTORIAL", ...])` |
| Date | ISO 8601 | `z.string().datetime()` |
| Array | Max length, element validation | `z.array(z.string()).max(5)` |
| JSON | Schema validation | Custom Zod object |

### 6.3 Sanitization

| Input | Sanitization | Rationale |
|-------|-------------|-----------|
| Email | `.trim().toLowerCase()` | Case-insensitive lookup |
| Username | `.trim().toLowerCase().replace(/[^a-z0-9_]/g, "")` | URL-safe, prevent homograph attacks |
| Display name | `.trim()` | Remove leading/trailing whitespace |
| Comment text | `.trim()`, HTML-stripped | Prevent stored XSS |
| Description | `.trim()`, HTML-stripped | Prevent stored XSS |
| URL fields | Protocol must be http or https | Prevent `javascript:` URLs |
| Search query | `.trim()`, max 100 chars | Prevent ReDoS |

### 6.4 File Upload Validation

| Check | Rule | Where Enforced |
|-------|------|----------------|
| MIME type | `video/mp4`, `video/quicktime`, `video/webm` | API (presign) + worker (ffprobe) |
| File extension | `.mp4`, `.mov`, `.webm` | API (presign) |
| File size | ≤ 100 MB | API (presign) + Bunny Storage limit |
| Duration | ≤ 60 seconds | Worker (ffprobe) |
| Resolution | ≥ 720×1280 | Worker (ffprobe) |
| Video codec | H.264, H.265 | Worker (ffprobe) |
| Audio codec | AAC | Worker (ffprobe) |
| Filename | No path traversal chars (`../`, `\`, null byte) | API (presign) |

**Defense in depth:** Validation happens at both the API layer (fast rejection) and the processing worker (authoritative check — never trust client-claimed metadata).

### 6.5 Output Encoding

| Output | Encoding | Rationale |
|--------|----------|-----------|
| JSON response | JSON serialization (auto) | Safe by default |
| CMS Markdown | Server-side sanitization with DOMPurify + rehype | CMS content can contain HTML |
| Error messages | No user input reflected directly | Prevent reflected XSS in error pages |
| Log entries | Structured logging (JSON) | Prevent log injection |

---

## 7. Secrets Management

### 7.1 Secret Hierarchy

| Level | Secrets | Storage | Access |
|-------|---------|---------|--------|
| Dev | Local `.env` file | `.env` (gitignored) | Developer's machine |
| CI/CD | Build secrets | GitHub Actions encrypted secrets | CI runner only |
| Staging | App secrets | Doppler / AWS Secrets Manager | Staging cluster |
| Production | App secrets | Doppler / AWS Secrets Manager | Production cluster via service account |
| Infrastructure | DB credentials, Redis password | Cloud provider secret manager (AWS Secrets Manager / Doppler) | Infra automation only |

### 7.2 Secret Rotation

| Secret | Rotation Frequency | Method |
|--------|-------------------|--------|
| JWT signing key | 90 days | Generate new key → add to rotation set → remove old after 15 min |
| Database password | 180 days | Update secret manager → rolling restart |
| Redis password | 180 days | Same as DB |
| Bunny Storage API key | On compromise only | Regenerate in Bunny dashboard |
| OAuth client secret | On compromise only | Regenerate in Google Cloud Console |
| API keys (third-party) | On compromise only | Per-provider process |

### 7.3 Secret Access Rules

- Secrets MUST NEVER be committed to version control
- `.env.example` MAY contain placeholder values (e.g., `DATABASE_URL=postgresql://user:pass@host:port/db`)
- Production secrets MUST be injected at runtime via environment variables from secrets manager
- Secrets MUST NOT be logged, included in error messages, or exposed in stack traces
- The `Authorization` header MUST be redacted in logs: `Authorization: Bearer ***`

### 7.4 JWT Key Rotation

```typescript
// token.service.ts

const keySet = [
  { kid: "key-1", key: process.env.JWT_SECRET_CURRENT, active: true },
  { kid: "key-2", key: process.env.JWT_SECRET_PREVIOUS, active: false },
];

// Signing: always use the active key
function sign(payload: JwtPayload): string {
  const activeKey = keySet.find(k => k.active);
  return jwt.sign(payload, activeKey.key, { keyid: activeKey.kid, ... });
}

// Verifying: try all keys in the set
function verify(token: string): JwtPayload {
  const decoded = jwt.decode(token, { complete: true });
  const key = keySet.find(k => k.kid === decoded.header.kid);
  return jwt.verify(token, key.key);
}
```

- Old key is kept for 15 minutes (access token TTL) after rotation to validate existing tokens
- After 15 minutes, old key is removed

---

## 8. Transport Security

### 8.1 TLS/SSL

| Requirement | Value |
|-------------|-------|
| TLS version | 1.2 minimum, 1.3 preferred |
| Cipher suites | TLS 1.3 suites + TLS 1.2 ECDHE suites |
| Certificate | Let's Encrypt (wildcard `*.shristy.app`) |
| Certificate renewal | Automatic (ACME / cert-manager) |
| HSTS | `max-age=31536000; includeSubDomains; preload` |

### 8.2 HTTP → HTTPS Redirect

- All HTTP requests MUST redirect to HTTPS with `301 Moved Permanently`
- The only exception is the health check endpoint (`GET /health`) which MAY accept HTTP
- HSTS header MUST be set on all HTTPS responses

### 8.3 Internal Service Communication

- Communication between NestJS and PostgreSQL MUST use TLS (or be on a private network)
- Communication between NestJS and Redis MUST use TLS (or be on a private network)
- Communication between NestJS and Meilisearch MUST use TLS
- In Kubernetes, internal communication MAY use plain HTTP if the network is isolated (pod-to-pod)

---

## 9. CORS & Security Headers

### 9.1 CORS Policy

```
Access-Control-Allow-Origin: https://shristy.app
Access-Control-Allow-Methods: GET, POST, PATCH, PUT, DELETE, OPTIONS
Access-Control-Allow-Headers: Authorization, Content-Type, Idempotency-Key, X-Request-Id
Access-Control-Expose-Headers: X-Request-Id, X-RateLimit-*
Access-Control-Allow-Credentials: true
Access-Control-Max-Age: 86400
```

- `Allow-Origin` is the exact frontend domain in production (never `*`)
- `Allow-Credentials: true` is required for refresh token cookie
- Preflight requests (`OPTIONS`) are cached for 24 hours

### 9.2 Security Headers

| Header | Value | Purpose |
|--------|-------|---------|
| `Strict-Transport-Security` | `max-age=31536000; includeSubDomains; preload` | Force HTTPS |
| `X-Content-Type-Options` | `nosniff` | Prevent MIME sniffing |
| `X-Frame-Options` | `DENY` | Prevent clickjacking |
| `Content-Security-Policy` | `default-src 'none'; frame-ancestors 'none'` | Prevent content injection |
| `Referrer-Policy` | `strict-origin-when-cross-origin` | Limit referrer leakage |
| `Permissions-Policy` | `camera=(), microphone=(), geolocation=()` | Disable unnecessary browser features |
| `Cross-Origin-Opener-Policy` | `same-origin` | Isolate browsing context |
| `Cross-Origin-Resource-Policy` | `same-origin` | Prevent cross-origin resource loading |

### 9.3 Cookie Security

| Cookie Property | Value | Reason |
|----------------|-------|--------|
| `HttpOnly` | `true` | Prevent JavaScript access (XSS protection) |
| `Secure` | `true` | Only sent over HTTPS |
| `SameSite` | `Strict` | Prevent CSRF |
| `Path` | `/` | Available to all routes |
| `Domain` | `.shristy.app` | Available to subdomains (api.shristy.app) |
| `Max-Age` | 30 days (2592000) | Matches refresh token TTL |

---

## 10. Rate Limiting & Abuse Prevention

### 10.1 Rate Limiting (see TRD-005 §5)

- Redis token bucket per identifier (user ID or IP)
- Tiered limits: auth (5/min), upload (3/min), write (30/min), read (100/min)
- 429 response with `Retry-After` header

### 10.2 Brute Force Protection

| Attack | Mitigation |
|--------|-----------|
| Password brute force | Rate limit (5 login attempts per minute per IP) |
| Account lockout | After 10 failed attempts in 15 min → account locked for 15 min |
| Username enumeration | Login returns same error for "user not found" and "wrong password" |
| Password reset abuse | Rate limit (3 reset requests per hour per email) |

### 10.3 Content Abuse Prevention

| Attack | Mitigation |
|--------|-----------|
| Comment spam | Rate limit (30 comments/min), repeated identical text blocked |
| Mass following | Rate limit (30 follows/min), max 5000 follows per user |
| Mass video upload | Rate limit (5 uploads/hour), max 50 videos/day per creator |
| Report spam | Rate limit (10 reports/hour), max 3 reports per video per user |
| Search abuse | Rate limit (100 searches/min), query length capped |

### 10.4 DDoS Protection

| Layer | Protection |
|-------|-----------|
| Edge | Bunny CDN / Cloudflare (rate limiting, challenge pages) |
| Application | Redis rate limiting (per-IP and per-user) |
| Database | Connection pool limits, query timeouts |
| WebSocket | Max 1 connection per user, heartbeat timeout |

---

## 11. Data Protection

### 11.1 Data Classification

| Classification | Examples | Storage | Encryption |
|---------------|----------|---------|------------|
| Public | Published videos, public profiles, categories | PostgreSQL, Bunny CDN | At rest (DB), in transit (TLS) |
| Internal | Audit logs, analytics, app settings | PostgreSQL | At rest, in transit |
| Confidential | User email, password hash, session tokens | PostgreSQL | At rest (column-level for tokens), in transit |
| Restricted | JWT signing keys, DB credentials, API keys | Secrets manager | At rest (envelope encryption) |

### 11.2 Encryption at Rest

| Data | Method |
|------|--------|
| PostgreSQL | Transparent Disk Encryption (cloud provider volume encryption) |
| Redis | Encrypted EBS volume (if self-hosted) / managed service encryption |
| Bunny Storage | Server-side encryption (SSE) |
| Backups | Encrypted S3 / Bunny Storage bucket |
| Secrets | Envelope encryption (AWS KMS / Doppler) |

### 11.3 Encryption in Transit

All network communication MUST use TLS 1.2+:
- Browser ↔ Next.js BFF: HTTPS
- Next.js BFF ↔ NestJS API: HTTPS
- NestJS API ↔ PostgreSQL: TLS
- NestJS API ↔ Redis: TLS
- NestJS API ↔ Meilisearch: HTTPS
- NestJS API ↔ Bunny Storage: HTTPS

### 11.4 PII Handling

| PII Type | Storage | Access | Retention |
|----------|---------|--------|-----------|
| Email | PostgreSQL (encrypted at rest) | Auth + Admin | Until account deletion |
| Password hash | PostgreSQL (bcrypt) | Auth only | Until account deletion |
| IP address | Sessions table, audit logs | Admin only | 90 days (audit), 30 days (session) |
| User Agent | Sessions table | Admin only | Until session expiry |
| Display name | PostgreSQL | Public | Until account deletion |
| Avatar image | Bunny CDN | Public | Until account deletion |

### 11.5 Data Minimization

- API responses MUST NOT include: `passwordHash`, `passwordResetToken`, `email` (unless own profile or admin), `ipAddress`, `userAgent` (unless admin)
- Prisma `select` MUST be used to explicitly choose fields — never `include` all fields for user-facing queries
- Admin endpoints MAY return additional fields but MUST require ADMIN+ role

---

## 12. Content Security

### 12.1 Video Content

| Threat | Mitigation |
|--------|-----------|
| Malicious file upload | MIME validation + ffprobe validation (codec, duration, resolution) |
| Virus/malware in upload | ClamAV scan (optional in Phase 1, recommended for production) |
| Copyrighted content | DMCA takedown process + report system |
| Illegal content | Moderation queue + auto-hide on 5+ reports |
| Deepfakes / misinformation | Content labeling (future), manual moderation |

### 12.2 User-Generated Text

| Content | Threat | Mitigation |
|---------|--------|-----------|
| Comments | Spam, profanity, harassment | Rate limiting + profanity filter + report system |
| Video titles/descriptions | Spam, misleading | Rate limiting + report system |
| Display names | Impersonation | Verified badges, manual review for reports |
| Bios | Spam, links to malicious sites | URL detection, max length |

### 12.3 Product Links

| Threat | Mitigation |
|--------|-----------|
| Phishing links | URL validation (must be http/https), domain reputation check (future) |
| Affiliate fraud | `isAffiliate` flag for disclosure |
| Malware distribution | Link scanning (Google Safe Browsing API, future) |
| Counterfeit products | Report system + brand verification |

### 12.4 CMS Content

CMS pages contain Markdown which MAY include HTML. This content is admin-authored, but MUST still be sanitized:

```typescript
import DOMPurify from "isomorphic-dompurify";

function sanitizeCmsContent(markdown: string): string {
  // Render Markdown to HTML, then sanitize
  const html = marked(markdown);
  return DOMPurify.sanitize(html, {
    ALLOWED_TAGS: ["h1", "h2", "h3", "p", "a", "ul", "ol", "li", "strong", "em", "code", "pre", "blockquote"],
    ALLOWED_ATTR: ["href", "title"],
    ALLOW_DATA_ATTR: false,
  });
}
```

---

## 13. Audit Logging

### 13.1 What to Log

| Category | Events |
|----------|--------|
| Authentication | Login success, login failure, logout, token refresh, password change |
| Authorization | Role change, permission escalation, access denied |
| Content | Video create, video delete, video remove (moderation), comment delete |
| User management | User suspend, user ban, user reinstate |
| Moderation | Report submit, report resolve, strike issued, appeal submit, appeal resolve |
| Admin actions | CMS page create/update/delete, announcement send, settings change |
| Data access | GDPR data export, GDPR data deletion |
| Security | Rate limit hit, suspicious activity detected |

### 13.2 Audit Log Entry

```json
{
  "id": "clxf...",
  "userId": "clx9...",
  "action": "video.removed",
  "entity": "video",
  "entityId": "clx5...",
  "metadata": {
    "reason": "Copyright infringement",
    "strikeCount": 2,
    "previousStatus": "PUBLISHED"
  },
  "ipAddress": "203.0.113.42",
  "userAgent": "Mozilla/5.0...",
  "requestId": "req_abc123",
  "createdAt": "2026-07-25T16:30:00.000Z"
}
```

### 13.3 Audit Log Requirements

- Audit logs MUST be immutable (append-only, no UPDATE or DELETE)
- Audit logs MUST be retained for 2 years (see TRD-004 §10)
- Audit logs MUST be accessible only to ADMIN+ role
- Audit logs MUST be exportable (CSV/JSON) for compliance audits
- Audit logs MUST be partitioned by month for query performance (see TRD-004 §7)

### 13.4 Security Monitoring

| Metric | Alert Threshold |
|--------|----------------|
| Failed logins per IP | > 20 in 5 minutes → alert + auto-block IP for 15 min |
| Failed logins per account | > 10 in 15 minutes → account lockout 15 min |
| Rate limit 429 responses | > 1000 in 5 minutes → investigate abuse |
| 5xx error rate | > 1% of requests → page on-call |
| Unusual API access pattern | > 500 requests/min from single token → investigate |
| Admin actions outside business hours | Alert (may be legitimate, but review) |
| DLQ entries | > 0 → investigate job failures |

---

## 14. GDPR & Privacy Compliance

### 14.1 Lawful Basis

| Data Processing | Lawful Basis | Justification |
|----------------|-------------|---------------|
| Account creation | Contract | Necessary to provide the service |
| Content engagement (likes, comments) | Contract | Core feature of the platform |
| Analytics (anonymized) | Legitimate interest | Product improvement |
| Email notifications | Consent | User can opt out |
| Marketing emails | Consent | Explicit opt-in required |
| Data retention | Legal obligation | Tax, audit requirements |

### 14.2 User Rights

| Right | Implementation |
|-------|---------------|
| Right to access | `GET /api/v1/users/me/export` — JSON export of all user data |
| Right to rectification | `PATCH /api/v1/users/me` — user can edit profile |
| Right to erasure | `DELETE /api/v1/users/me` — GDPR deletion (see TRD-004 §10.2) |
| Right to restrict processing | Account suspension (user-initiated) |
| Right to data portability | Export in machine-readable JSON format |
| Right to object | Unsubscribe from notifications, delete account |

### 14.3 Data Export

```
GET /api/v1/users/me/export

→ Generates JSON archive containing:
  - User profile (email, username, name, bio, image URL)
  - Creator/Brand profile
  - All videos (metadata, not video files — links to CDN)
  - All comments
  - All likes (video IDs)
  - All saves (video IDs)
  - All follows (follower/following IDs)
  - All notifications
  - Session history (IP, user agent, timestamps)

→ Uploaded to Bunny Storage with signed URL (24h expiry)
→ User receives email with download link
→ Export is deleted from Bunny Storage after 24h
→ Rate limited: 1 export request per 30 days
```

### 14.4 Data Deletion (Right to Erasure)

```
DELETE /api/v1/users/me

Request body:
{
  "password": "SecurePass123!",  // confirm identity
  "reason": "no_longer_needed"   // optional
}

→ Soft delete (30-day grace period):
  - Account is deactivated
  - User cannot log in
  - Content remains visible (comments show "[deleted]")
  - User can cancel deletion within 30 days

→ After 30 days (hard delete):
  - User record anonymized (see TRD-004 §10.2)
  - Likes, saves, follows deleted
  - Comments anonymized
  - Sessions, accounts deleted
  - Videos soft-deleted, then hard-deleted after additional 30 days
  - Audit log entry created: "user.deleted"
```

### 14.5 Cookie Policy

| Cookie | Purpose | TTL | Consent Required |
|--------|---------|-----|-----------------|
| `refresh_token` | Authentication | 30 days | No (strictly necessary) |
| `next-auth.csrf-token` | CSRF protection | Session | No (strictly necessary) |
| Analytics cookie (future) | Usage analytics | 1 year | Yes |

- The app MUST display a cookie consent banner for non-essential cookies
- Essential cookies (auth, CSRF) do not require consent
- Users MUST be able to opt out of analytics cookies

### 14.6 Privacy Policy

- A privacy policy MUST be available at `/privacy` (CMS page)
- The privacy policy MUST describe: what data is collected, how it's used, how long it's retained, user rights, contact information for data protection officer
- The privacy policy MUST be reviewed annually

---

## 15. Vulnerability Management

### 15.1 Dependency Scanning

| Tool | Frequency | Action |
|------|-----------|--------|
| `npm audit` | Every CI build | Fail build on high/critical vulnerabilities |
| Dependabot | Weekly | Auto-create PR for patch updates |
| Snyk (optional) | Weekly | Deep scan, license check |

### 15.2 SAST (Static Analysis)

| Tool | What | Frequency |
|------|------|-----------|
| ESLint security rules | Code patterns (eval, innerHTML, etc.) | Every CI build |
| `@typescript-eslint` | Type safety, strict mode | Every CI build |
| Semgrep (optional) | Security anti-patterns | Every CI build |

### 15.3 DAST (Dynamic Analysis)

| Tool | What | Frequency |
|------|------|-----------|
| OWASP ZAP | Automated vulnerability scan | Weekly against staging |
| Manual pentest | Full security review | Annually or before major release |

### 15.4 Security Checklist (OWASP Top 10)

| OWASP Risk | Mitigation | Status |
|-----------|-----------|--------|
| A01: Broken Access Control | RBAC guards + resource ownership checks + integration tests | Specified |
| A02: Cryptographic Failures | bcrypt passwords, TLS 1.2+, encryption at rest | Specified |
| A03: Injection | Prisma parameterized queries, Zod input validation | Specified |
| A04: Insecure Design | Threat modeling, security review process | Specified |
| A05: Security Misconfiguration | Security headers, CORS lockdown, least privilege | Specified |
| A06: Vulnerable Components | npm audit, Dependabot, Snyk | Specified |
| A07: Auth Failures | Rate limiting, account lockout, token rotation | Specified |
| A08: Data Integrity Failures | Code signing (CI), signed commits, package lockfile | Specified |
| A09: Logging & Monitoring | Audit logs, security monitoring, alerting | Specified |
| A10: SSRF | URL validation (block internal IPs), allowlist for outbound | Specified |

### 15.5 SSRF Protection

The API makes outbound requests to:
- Bunny Storage API (for presigned URLs)
- Meilisearch (for search indexing)
- HaveIBeenPwned API (for breach check)

All outbound URLs MUST be validated:
- Protocol MUST be `https`
- Domain MUST be in an allowlist: `storage.bunny.net`, `api.pwnedpasswords.com`, internal Meilisearch host
- IP resolution MUST NOT resolve to private ranges (10.0.0.0/8, 172.16.0.0/12, 192.168.0.0/16, 169.254.0.0/16, 127.0.0.0/8)

---

## 16. Incident Response

### 16.1 Incident Severity

| Severity | Definition | Response Time | Examples |
|----------|-----------|---------------|----------|
| SEV-1 | Critical — data breach or total outage | 15 min | Database compromised, all users locked out |
| SEV-2 | High — partial outage or security vulnerability | 1 hour | Auth service down, XSS vulnerability found |
| SEV-3 | Medium — degraded service or minor vulnerability | 4 hours | Search down, rate limiting bypass |
| SEV-4 | Low — cosmetic issue or non-urgent vulnerability | 24 hours | Missing security header, minor bug |

### 16.2 Incident Response Process

```
1. DETECT
   - Alert triggers (monitoring, user report, security researcher)
   │
2. TRIAGE
   - On-call engineer assesses severity
   - Creates incident channel (#incident-yyyymmdd)
   - Assigns incident commander
   │
3. CONTAIN
   - SEV-1/SEV-2: Rotate compromised secrets immediately
   - Block malicious IPs
   - Disable affected features if needed
   - Preserve evidence (logs, snapshots)
   │
4. ERADICATE
   - Fix root cause
   - Deploy fix to production
   - Verify fix is effective
   │
5. RECOVER
   - Restore service to normal
   - Monitor for recurrence for 24 hours
   │
6. POST-MORTEM
   - Within 48 hours: write incident report
   - Report includes: timeline, root cause, impact, actions taken, preventive measures
   - Share with team, track action items
```

### 16.3 Security Disclosure

- Security vulnerabilities MUST be reported to `security@shristy.app`
- The team MUST acknowledge receipt within 24 hours
- The team MUST provide a fix timeline within 72 hours
- Vulnerabilities MUST NOT be publicly disclosed until a fix is released
- Security researchers MAY be eligible for a bug bounty (future program)

---

## 17. Secure Development Lifecycle

### 17.1 Code Review

- All code changes MUST be reviewed by at least one other engineer
- Security-sensitive changes (auth, crypto, admin, payment) MUST be reviewed by a senior engineer
- PRs MUST pass: lint, typecheck, tests, security scan before merge

### 17.2 Security Review Checklist (for PRs)

- [ ] Input is validated with Zod
- [ ] No SQL injection vectors (Prisma parameterized queries only)
- [ ] No XSS vectors (no `dangerouslySetInnerHTML` without sanitization)
- [ ] No secrets in code or logs
- [ ] Auth guard is applied to protected endpoints
- [ ] RBAC guard is applied to role-restricted endpoints
- [ ] Resource ownership is checked
- [ ] Rate limiting is applied
- [ ] Audit log is written for security-relevant actions
- [ ] No sensitive data in error messages
- [ ] Dependencies are up to date (no known vulnerabilities)

### 17.3 Environment Isolation

| Environment | Purpose | Data | Access |
|-------------|---------|------|--------|
| Local | Development | Synthetic/mock data | Developer |
| Staging | Pre-production testing | Anonymized production data | Engineering team |
| Production | Live | Real user data | Restricted (on-call + admin) |

- Production database MUST NOT be accessible from developer machines
- Staging database MUST use anonymized/synthetic data (no real PII)
- Production secrets MUST NOT be accessible in staging

---

## 18. Constraints & Trade-offs

### 18.1 JWT vs Server-Side Sessions

**Decision:** JWT access tokens (15 min) + opaque refresh tokens (database-backed).

**Trade-off:** JWTs cannot be revoked instantly (they're valid until expiry). We accept a 15-minute window where a revoked user's access token still works. Mitigation: `sessionVersion` claim check reduces this to seconds. The benefit is stateless validation (no DB lookup per request) which is critical for performance at scale.

### 18.2 HTTP-only Cookie vs Body for Refresh Token

**Decision:** HTTP-only cookie.

**Trade-off:** See TRD-005 §27.4. Cookie-based refresh tokens are immune to XSS but require `Allow-Credentials: true` in CORS. The alternative (body-based) would require storing the refresh token in JavaScript memory, making it vulnerable to XSS. The cookie approach is more secure.

### 18.3 bcrypt vs Argon2

**Decision:** bcrypt (Phase 1), Argon2id (future).

**Trade-off:** bcrypt is proven, widely supported, and available in Node.js via `bcrypt`. Argon2id is the modern recommendation (winner of the Password Hashing Competition) but requires native compilation (`argon2` npm package). We start with bcrypt and migrate to Argon2id when the infrastructure supports it. Migration is transparent: on next login, re-hash with Argon2id.

### 18.4 HaveIBeenPwned Check

**Decision:** Enabled (k-anonymity model).

**Trade-off:** The breach check adds ~200ms to registration. The k-anonymity model (sending only first 5 chars of SHA-1 hash) ensures the password never leaves the server. The benefit (preventing use of known-breached passwords) outweighs the latency cost.

---

## 19. Acceptance Criteria

### 19.1 Authentication

- [ ] Passwords are hashed with bcrypt (cost ≥ 12 in production)
- [ ] Access tokens expire in 15 minutes
- [ ] Refresh tokens are rotated on every use
- [ ] Token reuse triggers session revocation (theft detection)
- [ ] Account lockout after 10 failed login attempts in 15 minutes
- [ ] Breach password check is implemented (HaveIBeenPwned k-anonymity)

### 19.2 Authorization

- [ ] RBAC matrix (§5.2) is enforced on all endpoints
- [ ] Resource ownership is checked for all mutations
- [ ] Admin endpoints require ADMIN+ role
- [ ] Super Admin endpoints require SUPER_ADMIN role

### 19.3 Input Validation

- [ ] Every request body is validated with Zod (strict mode)
- [ ] Every query parameter is validated
- [ ] File uploads are validated at API layer AND processing worker
- [ ] All user-generated text is sanitized (HTML-stripped)

### 19.4 Transport Security

- [ ] All endpoints use HTTPS (HTTP redirects to HTTPS)
- [ ] HSTS header is set with preload
- [ ] TLS 1.0 and 1.1 are disabled
- [ ] All security headers (§9.2) are set

### 19.5 Secrets

- [ ] No secrets in version control (`.env` is gitignored)
- [ ] Production secrets are in secrets manager (not environment variables in plaintext)
- [ ] JWT signing keys are rotated every 90 days
- [ ] `Authorization` header is redacted in logs

### 19.6 Data Protection

- [ ] Database is encrypted at rest
- [ ] PII fields are not included in API responses unless required
- [ ] Password hash is never included in any API response
- [ ] GDPR data export endpoint is implemented
- [ ] GDPR data deletion endpoint is implemented (soft delete + 30-day hard delete)

### 19.7 Audit Logging

- [ ] All security-relevant events are logged
- [ ] Audit logs are immutable (append-only)
- [ ] Audit logs are accessible only to ADMIN+
- [ ] Audit logs are retained for 2 years

### 19.8 Vulnerability Management

- [ ] `npm audit` runs on every CI build (fails on high/critical)
- [ ] Dependabot is enabled
- [ ] OWASP ZAP scan runs weekly against staging
- [ ] OWASP Top 10 checklist is reviewed before each release

### 19.9 Incident Response

- [ ] Incident severity levels are defined and documented
- [ ] On-call rotation is established
- [ ] Incident response process is documented and accessible
- [ ] Post-mortem template is available

---

## Change Log

| Version | Date | Change | Author |
|---------|------|--------|--------|
| 1.0 | 2026-07-25 | Initial draft | Security Engineering |
