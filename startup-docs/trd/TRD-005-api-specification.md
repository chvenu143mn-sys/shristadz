# TRD-005 — API Specification

| Field | Value |
|---|---|
| Document ID | TRD-005 |
| Title | API Specification — Shristy Video-First Product Discovery Platform |
| Status | Draft for Review |
| Version | 1.0 |
| Owner | Backend Engineering |
| Last Updated | 2026-07-25 |
| Classification | Internal — Engineering |
| Related Docs | TRD-001 System Architecture, TRD-002 Frontend Architecture, TRD-003 Backend Architecture, TRD-004 Database Design, TRD-006 Security Architecture |

---

## 1. Purpose

This document specifies the complete REST API for the Shristy platform. It covers every endpoint, request/response schemas, authentication, authorization, rate limiting, pagination, error model, idempotency, versioning, and the WebSocket real-time channel.

Requirements use RFC 2119 keywords: **MUST**, **SHALL**, **SHOULD**, **MAY**.

---

## 2. Current State Assessment

### 2.1 Phase 1 Reality

| Aspect | Current | Target |
|--------|---------|--------|
| API Layer | Next.js API routes (stubs, no handlers) | Next.js BFF → NestJS REST API |
| Base URL | `/api` (Next.js routes) | `https://api.shristy.app/api/v1` |
| Auth | NextAuth JWT (session cookie) | Bearer JWT access token + refresh token rotation |
| Data | Mock data from `src/features/feed/feed-data.ts` | Real PostgreSQL queries via Prisma |
| Validation | None | Zod schema validation on every request |
| Error Format | Ad-hoc | Standardized error envelope |
| Pagination | None | Cursor-based for feeds, offset for admin |
| Rate Limiting | None | Redis token bucket per user/IP |
| WebSocket | None | `wss://api.shristy.app/ws` for real-time notifications |

### 2.2 BFF Pattern

The Next.js app acts as a Backend-for-Frontend (BFF):

```
Browser → Next.js (BFF) → NestJS API → PostgreSQL / Redis / Meilisearch / Bunny
```

- The BFF MAY transform responses for specific UI needs
- The BFF MUST forward the user's JWT to the NestJS API
- The BFF MUST NOT perform business logic — it delegates to NestJS
- The BFF MAY batch multiple API calls for a single page render

---

## 3. API Conventions

### 3.1 Base URL

```
Production:  https://api.shristy.app/api/v1
Staging:     https://api.staging.shristy.app/api/v1
Local dev:   http://localhost:4000/api/v1
```

### 3.2 Content Type

- All request bodies and response bodies MUST be `application/json`
- File uploads use presigned URLs (direct to Bunny Storage), not multipart through the API
- The only multipart endpoint is `POST /upload/presign` which accepts metadata only (no file)

### 3.3 HTTP Methods

| Method | Semantics | Idempotent | Safe |
|--------|-----------|------------|------|
| GET | Read resource | Yes | Yes |
| POST | Create resource / perform action | No | No |
| PATCH | Partial update | No | No |
| PUT | Full replace | Yes | No |
| DELETE | Remove resource | Yes | No |

### 3.4 Status Codes

| Code | Meaning | Usage |
|------|---------|-------|
| 200 OK | Success | GET, PATCH, PUT, DELETE |
| 201 Created | Resource created | POST that creates a new entity |
| 204 No Content | Success, no body | DELETE with no response body |
| 400 Bad Request | Validation error | Malformed JSON, schema violation |
| 401 Unauthorized | Not authenticated | Missing/invalid/expired token |
| 403 Forbidden | Not authorized | Valid token, insufficient role |
| 404 Not Found | Resource missing | Entity does not exist |
| 409 Conflict | State conflict | Duplicate like, already following |
| 413 Payload Too Large | Upload too big | File exceeds 100 MB |
| 415 Unsupported Media Type | Wrong file type | Not in allowed MIME list |
| 422 Unprocessable Entity | Business rule violation | e.g., trying to like own video |
| 429 Too Many Requests | Rate limited | Exceeded rate limit |
| 500 Internal Server Error | Unhandled error | Bug, infrastructure failure |
| 502 Bad Gateway | Upstream failure | NestJS unreachable from BFF |
| 503 Service Unavailable | Dependency down | Redis, DB, or Meilisearch down |

### 3.5 Naming Conventions

- URLs use **kebab-case**: `/api/v1/product-links`
- JSON fields use **camelCase**: `creatorId`, `createdAt`, `isVerified`
- Query parameters use **camelCase**: `?categoryId=tech&cursor=abc`
- Resource names are **plural nouns**: `/videos`, `/users`, `/comments`
- Nested resources: `/videos/:videoId/comments`
- Resource IDs are cuid strings (25-30 chars)

### 3.6 Time Format

- All timestamps in API responses are ISO 8601 UTC strings: `"2026-07-25T14:30:00.000Z"`
- All timestamp inputs MUST be accepted in ISO 8601 format
- The API MUST NOT return epoch timestamps

### 3.7 Null vs Absent Fields

- Fields that are nullable in the database return `null` (not omitted)
- Fields that are always present are never omitted
- Optional fields in request bodies MAY be omitted; the server applies defaults

---

## 4. Authentication & Authorization

### 4.1 Authentication Scheme

| Aspect | Value |
|--------|-------|
| Token type | JWT (HS256 in dev, RS256 in prod) |
| Access token TTL | 15 minutes |
| Refresh token TTL | 30 days |
| Token location | `Authorization: Bearer <token>` header |
| Refresh token location | HTTP-only cookie (`refresh_token`) |
| Token refresh | `POST /api/v1/auth/refresh` |

### 4.2 JWT Payload

```json
{
  "sub": "user_cuid",
  "email": "user@shristy.app",
  "username": "johndoe",
  "role": "USER",
  "sessionId": "session_cuid",
  "iat": 1721913600,
  "exp": 1721914500,
  "iss": "shristy",
  "aud": "shristy-web"
}
```

- `sub` — user ID
- `role` — one of `USER`, `CREATOR`, `BRAND`, `MODERATOR`, `ADMIN`, `SUPER_ADMIN`
- `sessionId` — for session revocation
- `iat` / `exp` — issued-at and expiry (Unix epoch seconds)

### 4.3 Auth Header

All authenticated endpoints require:

```
Authorization: Bearer eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...
```

- Missing token → `401 UNAUTHORIZED`
- Expired token → `401 UNAUTHORIZED` with `code: "TOKEN_EXPIRED"`
- Invalid signature → `401 UNAUTHORIZED` with `code: "TOKEN_INVALID"`
- Valid token but user suspended → `403 FORBIDDEN` with `code: "ACCOUNT_SUSPENDED"`

### 4.4 Auth Levels

| Level | Description | Endpoints |
|-------|-------------|-----------|
| Public | No token required | `POST /auth/login`, `POST /auth/register`, `GET /videos/:id` (published), `GET /feed` |
| Optional | Token accepted if present, not required | `GET /feed` (personalized if logged in), `GET /videos/:id` (shows like status) |
| Authenticated | Valid token required | Most endpoints: like, comment, follow, upload, profile |
| Role-specific | Token must have specific role | `GET /admin/*` (MODERATOR+), `DELETE /admin/videos/:id` (ADMIN+) |

### 4.5 RBAC Matrix

| Endpoint | USER | CREATOR | BRAND | MODERATOR | ADMIN | SUPER_ADMIN |
|----------|------|---------|-------|-----------|-------|-------------|
| POST /videos | ❌ | ✅ | ✅ | ✅ | ✅ | ✅ |
| DELETE /videos/:id (own) | ❌ | ✅ | ✅ | ✅ | ✅ | ✅ |
| DELETE /videos/:id (any) | ❌ | ❌ | ❌ | ❌ | ✅ | ✅ |
| GET /admin/reports | ❌ | ❌ | ❌ | ✅ | ✅ | ✅ |
| PATCH /admin/reports/:id | ❌ | ❌ | ❌ | ✅ | ✅ | ✅ |
| GET /admin/users | ❌ | ❌ | ❌ | ❌ | ✅ | ✅ |
| PATCH /admin/users/:id/role | ❌ | ❌ | ❌ | ❌ | ❌ | ✅ |
| POST /admin/announcements | ❌ | ❌ | ❌ | ❌ | ✅ | ✅ |
| GET /admin/audit-logs | ❌ | ❌ | ❌ | ❌ | ✅ | ✅ |

---

## 5. Rate Limiting

### 5.1 Rate Limit Strategy

Redis-based token bucket per identifier (user ID if authenticated, IP if anonymous).

### 5.2 Rate Limit Tiers

| Tier | Endpoints | Limit | Window | Burst |
|------|-----------|-------|--------|-------|
| Auth | `POST /auth/login`, `POST /auth/register`, `POST /auth/forgot-password` | 5 | 1 min | 10 |
| Upload | `POST /upload/presign` | 3 | 1 min | 5 |
| Write | `POST /videos/:id/like`, `POST /videos/:id/comments`, `POST /users/:id/follow` | 30 | 1 min | 60 |
| Video create | `POST /videos` | 5 | 1 hour | 10 |
| Read | `GET /feed`, `GET /videos/:id`, `GET /search` | 100 | 1 min | 200 |
| Admin | `GET /admin/*` | 60 | 1 min | 120 |
| WebSocket | Connection per user | 1 concurrent | — | — |

### 5.3 Rate Limit Headers

Every response includes:

```
X-RateLimit-Limit: 100
X-RateLimit-Remaining: 87
X-RateLimit-Reset: 1721914500
```

When rate limited (429):

```
Retry-After: 23
X-RateLimit-Limit: 100
X-RateLimit-Remaining: 0
X-RateLimit-Reset: 1721914500
```

### 5.4 Response Body (429)

```json
{
  "error": {
    "code": "RATE_LIMITED",
    "message": "Too many requests. Please retry after 23 seconds.",
    "retryAfter": 23,
    "requestId": "req_abc123"
  }
}
```

---

## 6. Pagination

### 6.1 Cursor-Based Pagination (Feeds, Lists)

Used for: feed, search results, notifications, comments, user's videos, liked videos.

**Request:**

```
GET /api/v1/feed?cursor=eyJpZCI6InYxIiwicyI6MTIzNDU2fQ==&limit=10
```

| Parameter | Type | Default | Max | Description |
|-----------|------|---------|-----|-------------|
| `cursor` | string | null | — | Opaque base64 cursor from previous response |
| `limit` | int | 10 | 50 | Number of items per page |

**Response:**

```json
{
  "data": [ ... ],
  "nextCursor": "eyJpZCI6InYyIiwicyI6OTg3NjU0fQ==",
  "hasMore": true
}
```

- `nextCursor` is `null` when there are no more results
- `hasMore` is `false` when `nextCursor` is null
- The cursor is opaque — clients MUST NOT parse or construct cursors
- Cursors are stable: inserting new items between page fetches does not cause duplicates or skips

### 6.2 Offset Pagination (Admin Only)

Used for: admin dashboard tables where total count is needed.

**Request:**

```
GET /api/v1/admin/users?page=1&limit=20&sort=createdAt&order=desc
```

| Parameter | Type | Default | Description |
|-----------|------|---------|-------------|
| `page` | int | 1 | 1-indexed page number |
| `limit` | int | 20 | Items per page (max 100) |
| `sort` | string | `createdAt` | Sort field |
| `order` | string | `desc` | `asc` or `desc` |

**Response:**

```json
{
  "data": [ ... ],
  "pagination": {
    "page": 1,
    "limit": 20,
    "total": 1543,
    "totalPages": 78,
    "hasMore": true
  }
}
```

---

## 7. Error Model

### 7.1 Error Response Envelope

All errors follow this exact shape:

```json
{
  "error": {
    "code": "VALIDATION_ERROR",
    "message": "Request validation failed",
    "details": [
      {
        "field": "email",
        "message": "Invalid email format"
      }
    ],
    "requestId": "req_abc123",
    "retryable": false
  }
}
```

| Field | Type | Always Present | Description |
|-------|------|----------------|-------------|
| `code` | string | Yes | Machine-readable error code |
| `message` | string | Yes | Human-readable summary |
| `details` | array | No | Field-level validation errors (only for 400) |
| `requestId` | string | Yes | UUID for tracing |
| `retryable` | boolean | Yes | Whether the client should retry the request |

### 7.2 Error Code Registry

| Code | HTTP | Retryable | Description |
|------|------|-----------|-------------|
| `VALIDATION_ERROR` | 400 | No | Request body/query failed Zod validation |
| `UNAUTHORIZED` | 401 | No | No token provided |
| `TOKEN_EXPIRED` | 401 | Yes | Access token expired — client should refresh |
| `TOKEN_INVALID` | 401 | No | Malformed or bad signature |
| `FORBIDDEN` | 403 | No | Insufficient role/permission |
| `ACCOUNT_SUSPENDED` | 403 | No | User account is suspended |
| `NOT_FOUND` | 404 | No | Resource does not exist |
| `CONFLICT` | 409 | No | Duplicate resource (already liked, already following) |
| `BUSINESS_RULE_VIOLATION` | 422 | No | Valid request but violates business rule |
| `RATE_LIMITED` | 429 | Yes | Too many requests |
| `PAYLOAD_TOO_LARGE` | 413 | No | Upload exceeds 100 MB |
| `UNSUPPORTED_MEDIA_TYPE` | 415 | No | File type not allowed |
| `INTERNAL_ERROR` | 500 | Yes | Unhandled server error |
| `DATABASE_ERROR` | 500 | Yes | Prisma query failed |
| `CACHE_ERROR` | 500 | Yes | Redis operation failed (degraded) |
| `SEARCH_ERROR` | 500 | Yes | Meilisearch operation failed |
| `STORAGE_ERROR` | 500 | Yes | Bunny Storage operation failed |
| `SERVICE_UNAVAILABLE` | 503 | Yes | Dependency down (Redis, DB, Meilisearch) |

### 7.3 Validation Error Details

For `VALIDATION_ERROR` (400), the `details` array contains field-level errors:

```json
{
  "error": {
    "code": "VALIDATION_ERROR",
    "message": "Request validation failed",
    "details": [
      { "field": "email", "message": "Invalid email format" },
      { "field": "password", "message": "Password must be at least 8 characters" }
    ],
    "requestId": "req_abc123",
    "retryable": false
  }
}
```

### 7.4 Request ID

- Every response (success and error) MUST include `X-Request-Id` header
- The client MAY send `X-Request-Id` header to trace a request; the server uses it if present
- If not provided, the server generates a UUID
- The `requestId` in the error body matches the header

---

## 8. Common Schemas

### 8.1 Creator Summary

```json
{
  "id": "clx1...",
  "username": "techreviewer",
  "displayName": "Tech Reviewer",
  "image": "https://cdn.bunny.cc/shristy/avatars/u1.jpg",
  "isVerified": true,
  "followerCount": 15400,
  "category": {
    "id": "clx2...",
    "name": "Technology",
    "slug": "technology"
  }
}
```

### 8.2 Brand Summary

```json
{
  "id": "clx3...",
  "brandName": "AudioCraft",
  "logo": "https://cdn.bunny.cc/shristy/logos/b1.png",
  "isVerified": true,
  "category": {
    "id": "clx2...",
    "name": "Technology",
    "slug": "technology"
  }
}
```

### 8.3 Product Link

```json
{
  "id": "clx4...",
  "title": "AudioCraft Pro ANC Earbuds",
  "url": "https://shop.audiocraft.com/pro-anc",
  "price": "$149.99",
  "imageUrl": "https://cdn.bunny.cc/shristy/products/p1.jpg",
  "isAffiliate": true
}
```

### 8.4 Video (Full)

```json
{
  "id": "clx5...",
  "creator": {
    "id": "clx1...",
    "username": "techreviewer",
    "displayName": "Tech Reviewer",
    "image": "https://cdn.bunny.cc/shristy/avatars/u1.jpg",
    "isVerified": true
  },
  "title": "These ANC earbuds are incredible",
  "description": "After 2 weeks of testing...",
  "videoUrl": "https://cdn.bunny.cc/shristy/hls/v1/master.m3u8",
  "thumbnailUrl": "https://cdn.bunny.cc/shristy/thumbs/v1.jpg",
  "duration": 45,
  "contentType": "REVIEW",
  "category": {
    "id": "clx2...",
    "name": "Technology",
    "slug": "technology"
  },
  "viewCount": 12500,
  "likeCount": 890,
  "commentCount": 42,
  "shareCount": 15,
  "saveCount": 120,
  "isLiked": false,
  "isSaved": false,
  "isFollowing": false,
  "products": [
    {
      "id": "clx4...",
      "title": "AudioCraft Pro ANC Earbuds",
      "url": "https://shop.audiocraft.com/pro-anc",
      "price": "$149.99",
      "imageUrl": "https://cdn.bunny.cc/shristy/products/p1.jpg",
      "isAffiliate": true
    }
  ],
  "createdAt": "2026-07-25T10:00:00.000Z"
}
```

### 8.5 Comment

```json
{
  "id": "clx6...",
  "user": {
    "id": "clx7...",
    "username": "janesmith",
    "displayName": "Jane Smith",
    "image": "https://cdn.bunny.cc/shristy/avatars/u2.jpg"
  },
  "text": "Great review! Where did you buy them?",
  "createdAt": "2026-07-25T11:30:00.000Z"
}
```

### 8.6 Notification

```json
{
  "id": "clx8...",
  "type": "LIKE",
  "title": "janesmith liked your video",
  "body": null,
  "data": {
    "videoId": "clx5...",
    "actorId": "clx7...",
    "actorUsername": "janesmith",
    "actorImage": "https://cdn.bunny.cc/shristy/avatars/u2.jpg"
  },
  "isRead": false,
  "createdAt": "2026-07-25T12:00:00.000Z"
}
```

---

## 9. Endpoints — Authentication

### 9.1 POST /auth/register

Create a new user account.

**Request:**

```json
{
  "email": "user@shristy.app",
  "username": "johndoe",
  "password": "SecurePass123!",
  "name": "John Doe"
}
```

**Validation:**

| Field | Rules |
|-------|-------|
| `email` | Required, valid email, max 255 chars, lowercase |
| `username` | Required, 3-30 chars, alphanumeric + underscore, lowercase, unique |
| `password` | Required, min 8 chars, at least 1 letter + 1 number |
| `name` | Optional, max 100 chars |

**Response (201):**

```json
{
  "user": {
    "id": "clx9...",
    "email": "user@shristy.app",
    "username": "johndoe",
    "name": "John Doe",
    "role": "USER",
    "createdAt": "2026-07-25T14:00:00.000Z"
  },
  "accessToken": "eyJhbGci...",
  "expiresIn": 900
}
```

- Sets `refresh_token` HTTP-only cookie (30-day TTL, Secure, SameSite=Strict)
- New users have role `USER` — they must complete onboarding to become `CREATOR` or `BRAND`

**Errors:**

| Code | HTTP | Condition |
|------|------|-----------|
| `VALIDATION_ERROR` | 400 | Invalid email, weak password, short username |
| `CONFLICT` | 409 | Email or username already registered |

### 9.2 POST /auth/login

Authenticate with email + password.

**Request:**

```json
{
  "email": "user@shristy.app",
  "password": "SecurePass123!"
}
```

**Response (200):**

```json
{
  "user": {
    "id": "clx9...",
    "email": "user@shristy.app",
    "username": "johndoe",
    "name": "John Doe",
    "image": "https://cdn.bunny.cc/shristy/avatars/u1.jpg",
    "role": "CREATOR",
    "isVerified": false,
    "createdAt": "2026-07-25T14:00:00.000Z"
  },
  "accessToken": "eyJhbGci...",
  "expiresIn": 900
}
```

- Sets `refresh_token` HTTP-only cookie
- Response MUST NOT include `passwordHash`

**Errors:**

| Code | HTTP | Condition |
|------|------|-----------|
| `VALIDATION_ERROR` | 400 | Missing email or password |
| `UNAUTHORIZED` | 401 | Invalid credentials |
| `ACCOUNT_SUSPENDED` | 403 | Account is suspended |

### 9.3 POST /auth/refresh

Exchange refresh token for a new access token.

**Request:**

No body. Refresh token read from HTTP-only cookie.

**Response (200):**

```json
{
  "accessToken": "eyJhbGci...",
  "expiresIn": 900
}
```

- Implements refresh token rotation: old refresh token is invalidated, new one set in cookie
- If the old refresh token is reused (already rotated), ALL sessions for that user are revoked (token theft detection)

**Errors:**

| Code | HTTP | Condition |
|------|------|-----------|
| `UNAUTHORIZED` | 401 | No refresh token cookie |
| `TOKEN_INVALID` | 401 | Refresh token invalid or already rotated |

### 9.4 POST /auth/logout

Revoke the current session and clear tokens.

**Request:**

No body.

**Response (204):** No content.

- Deletes the session record from database
- Clears `refresh_token` cookie
- The client SHOULD discard the access token

### 9.5 GET /auth/me

Get the currently authenticated user.

**Auth:** Authenticated

**Response (200):**

```json
{
  "user": {
    "id": "clx9...",
    "email": "user@shristy.app",
    "username": "johndoe",
    "name": "John Doe",
    "image": "https://cdn.bunny.cc/shristy/avatars/u1.jpg",
    "bio": "Tech enthusiast reviewing gadgets",
    "role": "CREATOR",
    "isVerified": true,
    "followerCount": 15400,
    "followingCount": 89,
    "videoCount": 34,
    "createdAt": "2026-07-25T14:00:00.000Z"
  }
}
```

### 9.6 POST /auth/onboarding

Complete onboarding — upgrade a USER to CREATOR or BRAND.

**Auth:** Authenticated (role must be `USER`)

**Request (Creator):**

```json
{
  "accountType": "CREATOR",
  "displayName": "Tech Reviewer",
  "tagline": "Honest gadget reviews",
  "categoryId": "clx2...",
  "socialLinks": [
    { "label": "Instagram", "url": "https://instagram.com/techreviewer" }
  ]
}
```

**Request (Brand):**

```json
{
  "accountType": "BRAND",
  "brandName": "AudioCraft",
  "description": "Premium audio gear",
  "website": "https://audiocraft.com",
  "categoryId": "clx2..."
}
```

**Validation:**

| Field | Rules |
|-------|-------|
| `accountType` | Required, `CREATOR` or `BRAND` |
| `displayName` / `brandName` | Required, 2-100 chars |
| `tagline` | Optional, max 160 chars |
| `categoryId` | Required, must exist |
| `socialLinks` | Optional, array of `{label, url}` (max 5 links) |
| `website` | Optional, valid URL |

**Response (200):**

```json
{
  "user": {
    "id": "clx9...",
    "role": "CREATOR",
    "creatorProfile": {
      "id": "clxa...",
      "displayName": "Tech Reviewer",
      "tagline": "Honest gadget reviews",
      "categoryId": "clx2..."
    }
  }
}
```

- Updates user role to `CREATOR` or `BRAND`
- Creates `CreatorProfile` or `BrandProfile` record
- Returns new access token with updated role

**Errors:**

| Code | HTTP | Condition |
|------|------|-----------|
| `BUSINESS_RULE_VIOLATION` | 422 | User already has a profile (already onboarded) |

---

## 10. Endpoints — Feed

### 10.1 GET /feed

Get the video feed (for-you, trending, recent, following, or category).

**Auth:** Optional (personalized if authenticated)

**Query Parameters:**

| Parameter | Type | Default | Options | Description |
|-----------|------|---------|---------|-------------|
| `tab` | string | `foryou` | `foryou`, `trending`, `recent`, `following` | Feed type |
| `category` | string | `all` | category slug or `all` | Filter by category |
| `cursor` | string | null | — | Pagination cursor |
| `limit` | int | 10 | 1-50 | Items per page |

**Response (200):**

```json
{
  "data": [
    {
      "id": "clx5...",
      "creator": { ... },
      "title": "These ANC earbuds are incredible",
      "thumbnailUrl": "https://cdn.bunny.cc/shristy/thumbs/v1.jpg",
      "videoUrl": "https://cdn.bunny.cc/shristy/hls/v1/master.m3u8",
      "duration": 45,
      "contentType": "REVIEW",
      "viewCount": 12500,
      "likeCount": 890,
      "commentCount": 42,
      "isLiked": false,
      "isSaved": false,
      "isFollowing": false,
      "products": [ ... ],
      "createdAt": "2026-07-25T10:00:00.000Z"
    }
  ],
  "nextCursor": "eyJpZCI6InYyIiwicyI6OTg3NjU0fQ==",
  "hasMore": true
}
```

- `tab=following` requires authentication — returns 401 if no token
- `isLiked`, `isSaved`, `isFollowing` are `false` when not authenticated
- Feed excludes videos the user has seen in the last 24 hours (if authenticated)
- Trending tab only returns videos from the last 7 days

### 10.2 GET /feed/featured

Get featured videos (curated by admin).

**Auth:** Public

**Response (200):**

```json
{
  "data": [
    { ...video object... }
  ]
}
```

- Returns up to 5 featured videos
- No pagination (fixed set)

---

## 11. Endpoints — Videos

### 11.1 GET /videos/:id

Get a single video with full details.

**Auth:** Optional

**Response (200):** Video object (see §8.4)

**Side Effects:**

- Increments `viewCount` by 1 (debounced per user/IP — one view per user per 24h)
- View increment is fire-and-forget (does not block response)

**Errors:**

| Code | HTTP | Condition |
|------|------|-----------|
| `NOT_FOUND` | 404 | Video does not exist or is not published |

### 11.2 POST /videos

Create a new video (metadata only — actual upload via presigned URL).

**Auth:** Authenticated (CREATOR, BRAND, MODERATOR, ADMIN, SUPER_ADMIN)

**Request:**

```json
{
  "title": "These ANC earbuds are incredible",
  "description": "After 2 weeks of testing...",
  "categoryId": "clx2...",
  "contentType": "REVIEW",
  "products": [
    {
      "title": "AudioCraft Pro ANC Earbuds",
      "url": "https://shop.audiocraft.com/pro-anc",
      "price": "$149.99",
      "imageUrl": "https://cdn.bunny.cc/shristy/products/p1.jpg",
      "isAffiliate": true
    }
  ]
}
```

**Validation:**

| Field | Rules |
|-------|-------|
| `title` | Required, 1-200 chars |
| `description` | Optional, max 2000 chars |
| `categoryId` | Required, must exist |
| `contentType` | Required, one of `REVIEW`, `TUTORIAL`, `DEMO`, `UNBOXING`, `COMPARISON`, `OTHER` |
| `products` | Optional, max 5 product links per video |
| `products[].title` | Required, 1-200 chars |
| `products[].url` | Required, valid URL, max 500 chars |
| `products[].price` | Optional, max 20 chars |
| `products[].imageUrl` | Optional, valid URL |

**Response (201):**

```json
{
  "video": {
    "id": "clx5...",
    "status": "PENDING",
    "uploadUrl": "https://storage.bunny.net/shristy/uploads/clx5...?signed=..."
  }
}
```

- Creates Video record with `status: PENDING`
- Returns a presigned upload URL for the raw video file (valid for 15 minutes)
- After upload, client calls `POST /upload/complete` to trigger processing

### 11.3 PATCH /videos/:id

Update video metadata.

**Auth:** Authenticated (must be video owner or ADMIN+)

**Request:**

```json
{
  "title": "Updated title",
  "description": "Updated description",
  "categoryId": "clx3...",
  "products": [ ... ]
}
```

- All fields optional (partial update)
- `status`, `viewCount`, `likeCount` etc. are NOT editable via this endpoint

**Response (200):** Updated video object

**Errors:**

| Code | HTTP | Condition |
|------|------|-----------|
| `FORBIDDEN` | 403 | User is not the video owner |
| `NOT_FOUND` | 404 | Video does not exist |

### 11.4 DELETE /videos/:id

Delete a video (soft delete → hard delete after 30 days).

**Auth:** Authenticated (must be video owner or ADMIN+)

**Response (204):** No content

- Sets video `status: REMOVED`
- Triggers Meilisearch de-indexing
- Invalidates feed cache
- Removes all likes, saves, comments (cascade or soft-delete per retention policy)

### 11.5 POST /videos/:id/view

Register a video view (fire-and-forget analytics endpoint).

**Auth:** Optional

**Response (204):** No content

- Debounced: one view per user (or IP) per video per 24 hours
- Does not return an error if duplicate view — silently ignored
- Used by the client when video starts playing

---

## 12. Endpoints — Engagement

### 12.1 POST /videos/:id/like

Like a video.

**Auth:** Authenticated

**Response (200):**

```json
{
  "liked": true,
  "likeCount": 891
}
```

- Idempotent: if already liked, returns current state (no error)
- Increments `likeCount` on video
- Publishes `video.liked` event → triggers notification + analytics
- User cannot like their own video → `422 BUSINESS_RULE_VIOLATION`

### 12.2 DELETE /videos/:id/like

Unlike a video.

**Auth:** Authenticated

**Response (200):**

```json
{
  "liked": false,
  "likeCount": 889
}
```

- Idempotent: if not liked, returns current state
- Decrements `likeCount`
- Does NOT send an "unliked" notification

### 12.3 POST /videos/:id/save

Save a video (bookmark).

**Auth:** Authenticated

**Response (200):**

```json
{
  "saved": true,
  "saveCount": 121
}
```

- Idempotent

### 12.4 DELETE /videos/:id/save

Remove a saved video.

**Auth:** Authenticated

**Response (200):**

```json
{
  "saved": false,
  "saveCount": 119
}
```

### 12.5 POST /videos/:id/share

Register a share action (when user taps share).

**Auth:** Authenticated

**Response (200):**

```json
{
  "shared": true,
  "shareCount": 16
}
```

- Does NOT create a database record (just increments counter)
- Idempotent per share action (no dedup — each tap counts)

### 12.6 GET /videos/:id/comments

List comments for a video.

**Auth:** Public

**Query Parameters:**

| Parameter | Type | Default | Max | Description |
|-----------|------|---------|-----|-------------|
| `cursor` | string | null | — | Pagination cursor |
| `limit` | int | 20 | 50 | Items per page |

**Response (200):**

```json
{
  "data": [
    {
      "id": "clx6...",
      "user": { ... },
      "text": "Great review!",
      "createdAt": "2026-07-25T11:30:00.000Z"
    }
  ],
  "nextCursor": "eyJpZCI6ImMxIn0=",
  "hasMore": false
}
```

- Ordered by `createdAt ASC` (oldest first)
- Cursor is base64-encoded `{ "id": "lastCommentId" }`

### 12.7 POST /videos/:id/comments

Create a comment.

**Auth:** Authenticated

**Request:**

```json
{
  "text": "Great review! Where did you buy them?"
}
```

**Validation:**

| Field | Rules |
|-------|-------|
| `text` | Required, 1-500 chars, no HTML (plain text) |

**Response (201):**

```json
{
  "comment": {
    "id": "clx6...",
    "user": { ... },
    "text": "Great review! Where did you buy them?",
    "createdAt": "2026-07-25T11:30:00.000Z"
  }
}
```

- Increments `commentCount` on video
- Publishes `comment.posted` event → triggers notification + analytics
- Profanity filter: if comment contains flagged words, it is held for moderation (status: PENDING) — not immediately visible. (Future enhancement; Phase 1 accepts all comments.)

### 12.8 DELETE /videos/:id/comments/:commentId

Delete a comment.

**Auth:** Authenticated (must be comment author or video owner or MODERATOR+)

**Response (204):** No content

- Decrements `commentCount`
- Only the comment author, video owner, or moderators can delete

---

## 13. Endpoints — Users & Profiles

### 13.1 GET /users/:username

Get a user's public profile.

**Auth:** Optional

**Response (200):**

```json
{
  "user": {
    "id": "clx1...",
    "username": "techreviewer",
    "name": "Tech Reviewer",
    "image": "https://cdn.bunny.cc/shristy/avatars/u1.jpg",
    "bio": "Honest gadget reviews",
    "isVerified": true,
    "role": "CREATOR",
    "followerCount": 15400,
    "followingCount": 89,
    "videoCount": 34,
    "isFollowing": false,
    "createdAt": "2026-07-01T00:00:00.000Z"
  },
  "creatorProfile": {
    "displayName": "Tech Reviewer",
    "tagline": "Honest gadget reviews",
    "category": { ... },
    "socialLinks": [
      { "label": "Instagram", "url": "https://instagram.com/techreviewer" }
    ]
  }
}
```

- `creatorProfile` or `brandProfile` is included based on user role
- `isFollowing` is `false` when not authenticated

### 13.2 PATCH /users/me

Update own profile.

**Auth:** Authenticated

**Request:**

```json
{
  "name": "Updated Name",
  "bio": "Updated bio",
  "image": "https://cdn.bunny.cc/shristy/avatars/u1.jpg"
}
```

- All fields optional
- `image` is a URL — the client uploads to Bunny Storage first, then passes the URL
- `username` and `email` are NOT updatable via this endpoint (separate flows)

**Response (200):** Updated user object

### 13.3 PATCH /users/me/profile

Update creator or brand profile.

**Auth:** Authenticated (CREATOR or BRAND)

**Request (Creator):**

```json
{
  "displayName": "Updated Display Name",
  "tagline": "Updated tagline",
  "categoryId": "clx3...",
  "socialLinks": [ ... ]
}
```

**Request (Brand):**

```json
{
  "brandName": "Updated Brand",
  "description": "Updated description",
  "website": "https://updated.com",
  "categoryId": "clx3..."
}
```

**Response (200):** Updated profile object

### 13.4 POST /users/:id/follow

Follow a user.

**Auth:** Authenticated

**Response (200):**

```json
{
  "following": true,
  "followerCount": 15401
}
```

- Idempotent: if already following, returns current state
- Cannot follow yourself → `422 BUSINESS_RULE_VIOLATION`
- Increments `followerCount` on target, `followingCount` on follower
- Publishes `user.followed` event → triggers notification

### 13.5 DELETE /users/:id/follow

Unfollow a user.

**Auth:** Authenticated

**Response (200):**

```json
{
  "following": false,
  "followerCount": 15399
}
```

### 13.6 GET /users/:username/videos

Get videos created by a user.

**Auth:** Optional

**Query Parameters:** Same as feed (`cursor`, `limit`)

**Response (200):**

```json
{
  "data": [ { ...video object... } ],
  "nextCursor": "...",
  "hasMore": true
}
```

- Only returns `PUBLISHED` videos (unless requesting own profile)

### 13.7 GET /users/me/liked

Get videos the current user has liked.

**Auth:** Authenticated

**Response (200):** Same as feed response

### 13.8 GET /users/me/saved

Get videos the current user has saved.

**Auth:** Authenticated

**Response (200):** Same as feed response

---

## 14. Endpoints — Upload

### 14.1 POST /upload/presign

Get a presigned URL for uploading a video file to Bunny Storage.

**Auth:** Authenticated (CREATOR, BRAND, MODERATOR, ADMIN, SUPER_ADMIN)

**Request:**

```json
{
  "filename": "review.mp4",
  "contentType": "video/mp4",
  "size": 52428800
}
```

**Validation:**

| Field | Rules |
|-------|-------|
| `filename` | Required, max 255 chars, must have extension |
| `contentType` | Required, must be `video/mp4`, `video/quicktime`, or `video/webm` |
| `size` | Required, must be ≤ 104857600 (100 MB) |

**Response (200):**

```json
{
  "uploadUrl": "https://storage.bunny.net/shristy/uploads/clxb...?signed=...",
  "method": "PUT",
  "headers": {
    "Content-Type": "video/mp4"
  },
  "expiresIn": 900
}
```

- The presigned URL is valid for 15 minutes
- The client uploads the file directly to Bunny Storage (not through the API)
- After upload, client calls `POST /upload/complete`

### 14.2 POST /upload/complete

Notify the server that the video file has been uploaded. Triggers video processing.

**Auth:** Authenticated

**Request:**

```json
{
  "videoId": "clx5...",
  "storageKey": "uploads/clxb..."
}
```

**Validation:**

| Field | Rules |
|-------|-------|
| `videoId` | Required, must exist and belong to the authenticated user |
| `storageKey` | Required, must match the presigned URL's storage key |

**Response (202):**

```json
{
  "videoId": "clx5...",
  "status": "PROCESSING",
  "message": "Video is being processed. You will be notified when it's ready."
}
```

- Enqueues the `process-video` BullMQ job
- The client polls `GET /videos/:id` or receives a WebSocket event when processing completes
- If processing fails, video status becomes `FAILED` and the creator is notified

**Errors:**

| Code | HTTP | Condition |
|------|------|-----------|
| `NOT_FOUND` | 404 | Video does not exist |
| `FORBIDDEN` | 403 | Video belongs to another user |
| `CONFLICT` | 409 | Video is already processed or processing |
| `BUSINESS_RULE_VIOLATION` | 422 | File not found in Bunny Storage (upload did not complete) |

---

## 15. Endpoints — Search

### 15.1 GET /search

Search across videos, creators, and brands.

**Auth:** Public

**Query Parameters:**

| Parameter | Type | Default | Description |
|-----------|------|---------|-------------|
| `q` | string | Required | Search query (min 1 char, max 100 chars) |
| `index` | string | `all` | `all`, `videos`, `creators`, `brands` |
| `category` | string | null | Category slug filter |
| `cursor` | string | null | Pagination cursor |
| `limit` | int | 20 | Max 50 |

**Response (200):**

```json
{
  "data": {
    "videos": [
      {
        "id": "clx5...",
        "title": "These ANC earbuds are incredible",
        "thumbnailUrl": "...",
        "creator": { ... },
        "likeCount": 890,
        "_highlight": {
          "title": "These <mark>ANC</mark> earbuds are incredible"
        }
      }
    ],
    "creators": [
      {
        "id": "clx1...",
        "username": "techreviewer",
        "displayName": "Tech Reviewer",
        "image": "...",
        "followerCount": 15400
      }
    ],
    "brands": [
      {
        "id": "clx3...",
        "brandName": "AudioCraft",
        "logo": "...",
        "category": { ... }
      }
    ]
  },
  "nextCursor": "...",
  "hasMore": true
}
```

- When `index=all`, all three arrays are returned (limit applies per index)
- `_highlight` contains the search term wrapped in `<mark>` tags
- Search is powered by Meilisearch (see TRD-003 §8)

### 15.2 GET /search/suggest

Get auto-suggest results for a search prefix.

**Auth:** Public

**Query Parameters:**

| Parameter | Type | Default | Description |
|-----------|------|---------|-------------|
| `q` | string | Required | Prefix (min 1 char) |

**Response (200):**

```json
{
  "suggestions": [
    "ANC earbuds",
    "ANC headphones",
    "ANC gaming headset"
  ]
}
```

- Returns up to 5 suggestions
- Must respond in <50ms (Meilisearch is in-memory)

### 15.3 GET /search/trending

Get trending search queries.

**Auth:** Public

**Response (200):**

```json
{
  "trending": [
    "ANC earbuds",
    "skincare routine",
    "gaming chair",
    "mechanical keyboard",
    "standing desk"
  ]
}
```

- Top 10 searches in the last 24 hours
- Cached in Redis (TTL: 1 hour)

---

## 16. Endpoints — Notifications

### 16.1 GET /notifications

List notifications for the current user.

**Auth:** Authenticated

**Query Parameters:**

| Parameter | Type | Default | Description |
|-----------|------|---------|-------------|
| `cursor` | string | null | Pagination cursor |
| `limit` | int | 20 | Max 50 |
| `unreadOnly` | boolean | false | Only return unread notifications |

**Response (200):**

```json
{
  "data": [ { ...notification object... } ],
  "nextCursor": "...",
  "hasMore": false,
  "unreadCount": 3
}
```

- `unreadCount` is always included (for badge display)
- Ordered by `createdAt DESC` (newest first)

### 16.2 PATCH /notifications/:id/read

Mark a single notification as read.

**Auth:** Authenticated (must own the notification)

**Response (200):**

```json
{
  "id": "clx8...",
  "isRead": true,
  "unreadCount": 2
}
```

### 16.3 POST /notifications/read-all

Mark all notifications as read.

**Auth:** Authenticated

**Response (200):**

```json
{
  "updatedCount": 15,
  "unreadCount": 0
}
```

### 16.4 GET /notifications/unread-count

Get the unread notification count (lightweight endpoint for polling).

**Auth:** Authenticated

**Response (200):**

```json
{
  "unreadCount": 3
}
```

- MUST respond in <20ms (Redis-cached)
- Used by the client for periodic badge updates (every 30s) as fallback to WebSocket

---

## 17. Endpoints — Reports & Moderation

### 17.1 POST /reports

Submit a report for a video.

**Auth:** Authenticated

**Request:**

```json
{
  "videoId": "clx5...",
  "reason": "MISLEADING",
  "description": "The product link goes to a different product than shown"
}
```

**Validation:**

| Field | Rules |
|-------|-------|
| `videoId` | Required, must exist |
| `reason` | Required, one of `SPAM`, `MISLEADING`, `COPYRIGHT`, `COUNTERFEIT`, `ADULT`, `VIOLENCE`, `OTHER` |
| `description` | Optional, max 1000 chars |

**Response (201):**

```json
{
  "report": {
    "id": "clxc...",
    "status": "OPEN",
    "createdAt": "2026-07-25T15:00:00.000Z"
  }
}
```

- A user can only report a video once → duplicate report returns `409 CONFLICT`
- If a video receives 5+ reports within 1 hour, it is auto-hidden (`status: UNDER_REVIEW`)

### 17.2 GET /reports/reasons

Get the list of report reasons (for client UI).

**Auth:** Public

**Response (200):**

```json
{
  "reasons": [
    { "value": "SPAM", "label": "Spam or repetitive content" },
    { "value": "MISLEADING", "label": "Misleading or deceptive" },
    { "value": "COPYRIGHT", "label": "Copyright infringement" },
    { "value": "COUNTERFEIT", "label": "Counterfeit or fake product" },
    { "value": "ADULT", "label": "Adult or explicit content" },
    { "value": "VIOLENCE", "label": "Violence or harmful content" },
    { "value": "OTHER", "label": "Other" }
  ]
}
```

---

## 18. Endpoints — Categories

### 18.1 GET /categories

List all categories.

**Auth:** Public

**Response (200):**

```json
{
  "categories": [
    {
      "id": "clx2...",
      "name": "Technology",
      "slug": "technology",
      "icon": "Cpu"
    },
    {
      "id": "clxd...",
      "name": "Beauty",
      "slug": "beauty",
      "icon": "Sparkles"
    }
  ]
}
```

- Cached at CDN level (TTL: 1 hour) — categories rarely change
- `icon` is a Lucide icon name

---

## 19. Endpoints — Admin

### 19.1 GET /admin/dashboard

Get dashboard statistics.

**Auth:** ADMIN+

**Response (200):**

```json
{
  "stats": {
    "totalUsers": 15430,
    "totalCreators": 890,
    "totalBrands": 124,
    "totalVideos": 5670,
    "totalViews": 1240000,
    "totalLikes": 89000,
    "pendingReports": 12,
    "processingVideos": 3
  },
  "growth": {
    "users7d": 230,
    "videos7d": 45,
    "views7d": 89000
  }
}
```

### 19.2 GET /admin/users

List all users (offset pagination).

**Auth:** ADMIN+

**Query Parameters:**

| Parameter | Type | Default | Description |
|-----------|------|---------|-------------|
| `page` | int | 1 | Page number |
| `limit` | int | 20 | Max 100 |
| `search` | string | null | Search by username/email/name |
| `role` | string | null | Filter by role |
| `sort` | string | `createdAt` | Sort field |
| `order` | string | `desc` | `asc` or `desc` |

**Response (200):**

```json
{
  "data": [
    {
      "id": "clx9...",
      "email": "user@shristy.app",
      "username": "johndoe",
      "name": "John Doe",
      "role": "USER",
      "isVerified": false,
      "isSuspended": false,
      "followerCount": 0,
      "videoCount": 0,
      "createdAt": "2026-07-25T14:00:00.000Z"
    }
  ],
  "pagination": {
    "page": 1,
    "limit": 20,
    "total": 15430,
    "totalPages": 772,
    "hasMore": true
  }
}
```

### 19.3 PATCH /admin/users/:id/role

Change a user's role.

**Auth:** SUPER_ADMIN only

**Request:**

```json
{
  "role": "MODERATOR"
}
```

**Response (200):** Updated user object

### 19.4 PATCH /admin/users/:id/suspend

Suspend a user.

**Auth:** ADMIN+

**Request:**

```json
{
  "durationDays": 7,
  "reason": "Repeated copyright violations"
}
```

**Response (200):** Updated user object with `isSuspended: true`, `suspensionEndsAt: "..."`

### 19.5 GET /admin/videos

List all videos (including non-published).

**Auth:** MODERATOR+

**Response:** Same as admin users with offset pagination

### 19.6 DELETE /admin/videos/:id

Force-remove a video (moderation).

**Auth:** ADMIN+

**Request:**

```json
{
  "reason": "Copyright infringement",
  "strikeCreator": true
}
```

**Response (204):** No content

- If `strikeCreator` is true, increments creator's `strikeCount`
- Strike thresholds: 1=warning, 2=7-day suspension, 3=30-day, 4=permanent ban

### 19.7 GET /admin/reports

List moderation reports.

**Auth:** MODERATOR+

**Query Parameters:**

| Parameter | Type | Default | Description |
|-----------|------|---------|-------------|
| `status` | string | `OPEN` | `OPEN`, `UNDER_REVIEW`, `RESOLVED`, `DISMISSED`, `ESCALATED` |
| `page` | int | 1 | |
| `limit` | int | 20 | |

**Response (200):**

```json
{
  "data": [
    {
      "id": "clxc...",
      "video": { ... },
      "reporter": { ... },
      "reason": "MISLEADING",
      "description": "...",
      "status": "OPEN",
      "createdAt": "2026-07-25T15:00:00.000Z"
    }
  ],
  "pagination": { ... }
}
```

### 19.8 PATCH /admin/reports/:id

Update a report's status (moderator action).

**Auth:** MODERATOR+

**Request:**

```json
{
  "status": "RESOLVED",
  "action": "REMOVE_VIDEO",
  "strikeCreator": true,
  "notes": "Confirmed counterfeit product link"
}
```

**Response (200):** Updated report object

**Actions:**

| Action | Effect |
|--------|--------|
| `DISMISS` | Report dismissed, video stays published |
| `REMOVE_VIDEO` | Video status → REMOVED, optional strike |
| `ESCALATE` | Report → ESCALATED, notify Super Admin |

### 19.9 POST /admin/announcements

Send a broadcast notification to all users.

**Auth:** ADMIN+

**Request:**

```json
{
  "title": "New feature: Categories!",
  "body": "We've added category filters to the feed."
}
```

**Response (201):**

```json
{
  "announcement": {
    "id": "clxe...",
    "recipientCount": 15430,
    "createdAt": "2026-07-25T16:00:00.000Z"
  }
}
```

- Enqueues a bulk notification job (processed in batches of 1000)
- Does not block the response — returns immediately

### 19.10 GET /admin/audit-logs

List audit logs.

**Auth:** ADMIN+

**Query Parameters:**

| Parameter | Type | Default | Description |
|-----------|------|---------|-------------|
| `userId` | string | null | Filter by user |
| `action` | string | null | Filter by action (e.g., `video.removed`) |
| `entity` | string | null | Filter by entity type |
| `page` | int | 1 | |
| `limit` | int | 50 | |
| `from` | string | null | ISO date |
| `to` | string | null | ISO date |

**Response (200):**

```json
{
  "data": [
    {
      "id": "clxf...",
      "user": { ... },
      "action": "video.removed",
      "entity": "video",
      "entityId": "clx5...",
      "metadata": {
        "reason": "Copyright infringement",
        "strikeCount": 2
      },
      "createdAt": "2026-07-25T16:30:00.000Z"
    }
  ],
  "pagination": { ... }
}
```

---

## 20. Endpoints — CMS & Settings

### 20.1 GET /cms/pages/:slug

Get a CMS page (e.g., terms, privacy, about).

**Auth:** Public

**Response (200):**

```json
{
  "page": {
    "id": "clxg...",
    "slug": "privacy-policy",
    "title": "Privacy Policy",
    "content": "## Privacy Policy\n\nWe respect your privacy...",
    "updatedAt": "2026-07-20T00:00:00.000Z"
  }
}
```

- `content` is Markdown
- Cached at CDN level (TTL: 10 minutes)

### 20.2 POST /admin/cms/pages

Create a CMS page.

**Auth:** ADMIN+

**Request:**

```json
{
  "slug": "about-us",
  "title": "About Us",
  "content": "## About Shristy\n\n..."
}
```

### 20.3 PATCH /admin/cms/pages/:id

Update a CMS page.

**Auth:** ADMIN+

### 20.4 DELETE /admin/cms/pages/:id

Delete a CMS page.

**Auth:** ADMIN+

---

## 21. WebSocket API

### 21.1 Connection

```
wss://api.shristy.app/ws?token=<jwt_access_token>
```

- Connection MUST be authenticated via JWT in query parameter
- If token is expired or invalid, server sends an error frame and closes with code 4401
- Client MUST send a heartbeat ping every 30 seconds; server closes with code 4408 if no ping for 60 seconds
- Client SHOULD auto-reconnect with exponential backoff (1s, 2s, 4s, 8s, max 30s)

### 21.2 Message Format

All WebSocket messages are JSON:

```json
{
  "type": "notification",
  "data": { ... }
}
```

### 21.3 Server → Client Events

| Event Type | Payload | Description |
|-----------|---------|-------------|
| `notification` | Notification object | New notification (like, comment, follow, etc.) |
| `notification:read` | `{ "id": "...", "unreadCount": 2 }` | Notification marked read (sync across tabs) |
| `video:published` | `{ "videoId": "...", "status": "PUBLISHED" }` | Own video finished processing |
| `video:failed` | `{ "videoId": "...", "status": "FAILED", "reason": "..." }` | Own video processing failed |
| `report:update` | `{ "reportId": "...", "status": "RESOLVED" }` | Report status changed (moderators) |

### 21.4 Client → Server Events

| Event Type | Payload | Description |
|-----------|---------|-------------|
| `ping` | `{ "type": "ping" }` | Heartbeat |
| `subscribe` | `{ "type": "subscribe", "channel": "notifications" }` | Subscribe to a channel |

### 21.5 Close Codes

| Code | Meaning |
|------|---------|
| 1000 | Normal closure |
| 4401 | Authentication failed |
| 4408 | Heartbeat timeout |
| 4429 | Too many connections (1 per user) |

---

## 22. Idempotency

### 22.1 Idempotency Key

For `POST` endpoints that create resources or perform mutations, the client MAY send an `Idempotency-Key` header:

```
Idempotency-Key: 550e8400-e29b-41d4-a716-446655440000
```

- If the same `Idempotency-Key` is sent within 24 hours, the server returns the original response
- The key is stored in Redis with the response payload (TTL: 24h)
- Supported on: `POST /videos`, `POST /videos/:id/like`, `POST /videos/:id/comments`, `POST /users/:id/follow`, `POST /reports`
- Like/follow/comment endpoints are already idempotent by nature, but the key prevents double-execution if the network duplicates a request

### 22.2 Example

```
POST /api/v1/videos/v1/like
Idempotency-Key: 550e8400-e29b-41d4-a716-446655440000
Authorization: Bearer ...

→ First request: 200 OK { "liked": true, "likeCount": 891 }

POST /api/v1/videos/v1/like
Idempotency-Key: 550e8400-e29b-41d4-a716-446655440000
Authorization: Bearer ...

→ Second request (same key): 200 OK { "liked": true, "likeCount": 891 } (cached, no DB write)
```

---

## 23. Versioning & Deprecation

### 23.1 Versioning Strategy

- API version is in the URL path: `/api/v1/`, `/api/v2/`
- Only major versions — no minor versions in the URL
- Breaking changes require a new major version
- Non-breaking changes (adding fields, adding endpoints) do NOT require a new version

### 23.2 Backward Compatibility

Within a major version, the API MUST NOT:
- Remove existing fields from responses
- Change field types
- Change HTTP status codes
- Require previously optional fields
- Change URL paths

Within a major version, the API MAY:
- Add new fields to responses (clients MUST ignore unknown fields)
- Add new optional fields to requests
- Add new endpoints
- Add new enum values (clients MUST handle unknown enum values gracefully)
- Deprecate fields (marked with `Deprecation` header in response, removed in next major version)

### 23.3 Deprecation Process

1. Field/endpoint is marked deprecated — response includes `Deprecation: true` header
2. Deprecation is announced in the API changelog and developer documentation
3. The deprecated feature works for at least 6 months
4. The deprecated feature is removed in the next major version

---

## 24. CORS & Security Headers

### 24.1 CORS

```
Access-Control-Allow-Origin: https://shristy.app
Access-Control-Allow-Methods: GET, POST, PATCH, PUT, DELETE, OPTIONS
Access-Control-Allow-Headers: Authorization, Content-Type, Idempotency-Key, X-Request-Id
Access-Control-Expose-Headers: X-Request-Id, X-RateLimit-Limit, X-RateLimit-Remaining, X-RateLimit-Reset
Access-Control-Allow-Credentials: true
Access-Control-Max-Age: 86400
```

- In production, `Allow-Origin` is the exact frontend domain (not `*`)
- Credentials are allowed (for refresh token cookie)
- Preflight requests are cached for 24 hours

### 24.2 Security Headers

```
Strict-Transport-Security: max-age=31536000; includeSubDomains; preload
X-Content-Type-Options: nosniff
X-Frame-Options: DENY
Content-Security-Policy: default-src 'none'; frame-ancestors 'none'
Referrer-Policy: strict-origin-when-cross-origin
Permissions-Policy: camera=(), microphone=(), geolocation=()
```

---

## 25. Response Headers

### 25.1 Standard Headers (All Responses)

| Header | Value | Description |
|--------|-------|-------------|
| `Content-Type` | `application/json; charset=utf-8` | All responses are JSON |
| `X-Request-Id` | UUID | Request tracing ID |
| `X-Response-Time` | `42ms` | Server processing time |

### 25.2 Rate Limit Headers

Always present on all responses:

| Header | Description |
|--------|-------------|
| `X-RateLimit-Limit` | Max requests per window |
| `X-RateLimit-Remaining` | Remaining requests in window |
| `X-RateLimit-Reset` | Unix timestamp when window resets |

### 25.3 Cache Headers

| Endpoint | `Cache-Control` | Rationale |
|----------|-----------------|-----------|
| `GET /feed` | `no-cache` | Freshness is critical |
| `GET /videos/:id` | `public, max-age=30` | Slightly cacheable |
| `GET /categories` | `public, max-age=3600` | Rarely changes |
| `GET /cms/pages/:slug` | `public, max-age=600` | CMS content |
| `GET /search/trending` | `public, max-age=3600` | Cached in Redis |
| Auth endpoints | `no-store` | Never cache auth |

---

## 26. Endpoint Summary

### 26.1 Complete Endpoint Table

| Method | Path | Auth | Description |
|--------|------|------|-------------|
| POST | `/auth/register` | Public | Register new account |
| POST | `/auth/login` | Public | Login with email/password |
| POST | `/auth/refresh` | Refresh token | Refresh access token |
| POST | `/auth/logout` | Authenticated | Logout (revoke session) |
| GET | `/auth/me` | Authenticated | Get current user |
| POST | `/auth/onboarding` | Authenticated | Complete onboarding |
| GET | `/feed` | Optional | Get video feed |
| GET | `/feed/featured` | Public | Get featured videos |
| GET | `/videos/:id` | Optional | Get single video |
| POST | `/videos` | Creator+ | Create video |
| PATCH | `/videos/:id` | Owner/Admin | Update video |
| DELETE | `/videos/:id` | Owner/Admin | Delete video |
| POST | `/videos/:id/view` | Optional | Register view |
| POST | `/videos/:id/like` | Authenticated | Like video |
| DELETE | `/videos/:id/like` | Authenticated | Unlike video |
| POST | `/videos/:id/save` | Authenticated | Save video |
| DELETE | `/videos/:id/save` | Authenticated | Unsave video |
| POST | `/videos/:id/share` | Authenticated | Register share |
| GET | `/videos/:id/comments` | Public | List comments |
| POST | `/videos/:id/comments` | Authenticated | Create comment |
| DELETE | `/videos/:id/comments/:commentId` | Author/Owner/Mod | Delete comment |
| GET | `/users/:username` | Optional | Get public profile |
| PATCH | `/users/me` | Authenticated | Update own profile |
| PATCH | `/users/me/profile` | Creator/Brand | Update creator/brand profile |
| POST | `/users/:id/follow` | Authenticated | Follow user |
| DELETE | `/users/:id/follow` | Authenticated | Unfollow user |
| GET | `/users/:username/videos` | Optional | Get user's videos |
| GET | `/users/me/liked` | Authenticated | Get liked videos |
| GET | `/users/me/saved` | Authenticated | Get saved videos |
| POST | `/upload/presign` | Creator+ | Get presigned upload URL |
| POST | `/upload/complete` | Authenticated | Notify upload complete |
| GET | `/search` | Public | Search videos/creators/brands |
| GET | `/search/suggest` | Public | Auto-suggest |
| GET | `/search/trending` | Public | Trending searches |
| GET | `/notifications` | Authenticated | List notifications |
| PATCH | `/notifications/:id/read` | Authenticated | Mark notification read |
| POST | `/notifications/read-all` | Authenticated | Mark all read |
| GET | `/notifications/unread-count` | Authenticated | Unread count |
| POST | `/reports` | Authenticated | Submit report |
| GET | `/reports/reasons` | Public | Get report reasons |
| GET | `/categories` | Public | List categories |
| GET | `/cms/pages/:slug` | Public | Get CMS page |
| GET | `/admin/dashboard` | Admin+ | Dashboard stats |
| GET | `/admin/users` | Admin+ | List users |
| PATCH | `/admin/users/:id/role` | Super Admin | Change user role |
| PATCH | `/admin/users/:id/suspend` | Admin+ | Suspend user |
| GET | `/admin/videos` | Moderator+ | List all videos |
| DELETE | `/admin/videos/:id` | Admin+ | Force-remove video |
| GET | `/admin/reports` | Moderator+ | List reports |
| PATCH | `/admin/reports/:id` | Moderator+ | Update report |
| POST | `/admin/announcements` | Admin+ | Send announcement |
| GET | `/admin/audit-logs` | Admin+ | List audit logs |
| POST | `/admin/cms/pages` | Admin+ | Create CMS page |
| PATCH | `/admin/cms/pages/:id` | Admin+ | Update CMS page |
| DELETE | `/admin/cms/pages/:id` | Admin+ | Delete CMS page |
| WS | `/ws` | Authenticated | Real-time notifications |

**Total: 54 REST endpoints + 1 WebSocket**

### 26.2 Module → Endpoint Mapping

| Module | Endpoints |
|--------|-----------|
| AuthModule | `/auth/*` (6 endpoints) |
| FeedModule | `/feed/*` (2 endpoints) |
| VideoModule | `/videos/*` (12 endpoints) |
| UserModule | `/users/*` (8 endpoints) |
| UploadModule | `/upload/*` (2 endpoints) |
| SearchModule | `/search/*` (3 endpoints) |
| NotificationModule | `/notifications/*` (4 endpoints) |
| ModerationModule | `/reports/*` (2 endpoints), `/admin/reports/*` (2 endpoints) |
| AdminModule | `/admin/*` (12 endpoints) |
| CmsModule | `/cms/*` (1 endpoint), `/admin/cms/*` (3 endpoints) |

---

## 27. Constraints & Trade-offs

### 27.1 REST vs GraphQL

**Decision:** REST.

**Trade-off:** REST requires multiple round-trips for complex data needs (e.g., feed page needs videos + creator profiles + product links). GraphQL would allow a single query. However, REST is simpler to cache (HTTP caching, CDN), simpler to secure (per-endpoint rate limits), and the BFF layer in Next.js can batch and transform responses. The BFF already solves the over-fetching problem.

### 27.2 Cursor vs Offset Pagination

**Decision:** Cursor for user-facing feeds, offset for admin.

**Trade-off:** Cursor pagination does not support jumping to a specific page or calculating total count. Admin tables need "page 3 of 78" UI. For user-facing feeds, cursor is superior — stable, fast, no duplicates. Admin endpoints use offset because they have lower traffic and need total count.

### 27.3 Sync vs Async Video Processing

**Decision:** Async (202 Accepted).

**Trade-off:** The upload-complete endpoint returns immediately with `202 Accepted` while processing happens in the background. The client must poll or wait for a WebSocket event. This is better than blocking the request for 2+ minutes during transcoding, which would hit timeouts and consume server resources.

### 27.4 HTTP-only Cookie vs Body for Refresh Token

**Decision:** HTTP-only cookie.

**Trade-off:** The refresh token is in an HTTP-only, Secure, SameSite=Strict cookie, making it immune to XSS theft. The trade-off is that the API cannot be called directly from non-browser clients (mobile apps, CLI tools) without a cookie jar. For Phase 1 (web only), this is fine. For mobile, we would add a `refreshToken` field in the response body for non-browser clients, detected via `User-Agent` or a separate mobile auth flow.

---

## 28. Acceptance Criteria

### 28.1 Conformance

- [ ] All endpoints return `application/json`
- [ ] All timestamps are ISO 8601 UTC
- [ ] All JSON fields use camelCase
- [ ] All error responses follow the standard envelope (§7)
- [ ] All responses include `X-Request-Id` header
- [ ] All responses include rate limit headers

### 28.2 Authentication

- [ ] All authenticated endpoints return `401` without a token
- [ ] Expired tokens return `401` with `code: TOKEN_EXPIRED`
- [ ] Refresh token rotation is implemented (old token invalidated)
- [ ] Token reuse (theft detection) revokes all sessions
- [ ] RBAC matrix (§4.5) is enforced on all endpoints

### 28.3 Validation

- [ ] Every request body is validated with Zod
- [ ] Validation errors return `400` with field-level `details`
- [ ] Query parameters are validated (cursor format, limit range)
- [ ] Unknown fields in request body are rejected (strict mode)

### 28.4 Pagination

- [ ] Feed endpoints use cursor pagination
- [ ] Cursor pagination is stable (no duplicates when new items inserted)
- [ ] Admin endpoints use offset pagination with total count
- [ ] `limit` is capped at 50 (cursor) / 100 (offset)

### 28.5 Rate Limiting

- [ ] Rate limit tiers (§5.2) are enforced
- [ ] Rate-limited responses include `Retry-After` header
- [ ] Rate limit counters are per-user (authenticated) or per-IP (anonymous)

### 28.6 WebSocket

- [ ] WebSocket connection requires valid JWT
- [ ] Heartbeat (ping/pong) detects dead connections within 60s
- [ ] Notifications are delivered in real-time via WebSocket
- [ ] Client auto-reconnects with exponential backoff

### 28.7 Idempotency

- [ ] `Idempotency-Key` header is supported on POST endpoints
- [ ] Duplicate requests with same key return cached response
- [ ] Idempotency keys expire after 24 hours

### 28.8 Documentation

- [ ] OpenAPI 3.1 specification is generated from the codebase
- [ ] API documentation is available at `/api/docs` (Swagger UI) in non-production
- [ ] Every endpoint has a description, request schema, response schema, and error codes
- [ ] Breaking changes are documented in the changelog

---

## Change Log

| Version | Date | Change | Author |
|---------|------|--------|--------|
| 1.0 | 2026-07-25 | Initial draft — 54 REST endpoints + 1 WebSocket | Backend Engineering |
