# TRD-003 — Backend Architecture

| Field | Value |
|---|---|
| Document ID | TRD-003 |
| Title | Backend Architecture — Shristy Video-First Product Discovery Platform |
| Status | Draft for Review |
| Version | 1.0 |
| Owner | Backend Engineering |
| Last Updated | 2026-07-25 |
| Classification | Internal — Engineering |
| Related Docs | TRD-001 System Architecture, TRD-004 Database Design, TRD-005 API Specification, TRD-006 Security |

---

## 1. Purpose

This document specifies the backend architecture for the Shristy platform. It covers the transition from the current Phase 1 state (Next.js API routes + Prisma + mock data) to a production NestJS modular monolith backed by PostgreSQL, Redis, Meilisearch, and Bunny Storage/CDN.

The backend is responsible for: authentication, user management, video metadata, feed ranking, search indexing, notification delivery, content moderation, upload processing, and analytics ingestion.

Requirements use RFC 2119 keywords: **MUST**, **SHALL**, **SHOULD**, **MAY**.

---

## 2. Goals & Non-Goals

### 2.1 Phase 1 Goals

- Replace mock data with real API responses
- Keep Next.js as the BFF layer; introduce NestJS as the backend
- Implement authentication, CRUD for videos, feed, search, engagement (like/save/comment/follow), notifications, reports
- Background job processing for upload pipeline, notifications, and analytics

### 2.2 Non-Goals (Phase 1)

- Microservices split (stay modular monolith)
- Live streaming
- Real-time messaging (WebSocket notifications only for activity feed)
- Creator payouts / monetization
- Advertisement system
- AI-powered recommendations (placeholder ranking only)

### 2.3 Future Goals

- Extract feed engine as a microservice when feed computation exceeds 200ms p95
- Extract search as a microservice if Meilisearch needs horizontal scaling
- Extract video processing as a separate service if transcoding queue depth exceeds 100

---

## 3. Current State

### 3.1 What Exists

| Layer | Implementation | Status |
|-------|---------------|--------|
| API | Next.js API routes | Not yet implemented (routes defined, no handlers) |
| ORM | Prisma 5.22 (SQLite dev) | Schema complete, 17 models |
| Auth | NextAuth 4.24.7 (credentials, JWT) | Working for dev |
| Services | `src/services/` layer | Stubs — api/client.ts, auth, storage, upload, analytics, links, notification, moderation |
| Data | `src/features/feed/feed-data.ts` | Mock data: 4 creators, 4 brands, 5 products, 5 videos, 7 comments |

### 3.2 Prisma Models (already defined)

```
User, Account, Session, VerificationToken,
CreatorProfile, BrandProfile, Category,
Video, ProductLink,
Like, Save, Comment, Follow,
Report, Notification,
CmsPage, AppSetting, AuditLog
```

These models are PostgreSQL-compatible in shape. The migration from SQLite to PostgreSQL requires:
- Enum types (currently stored as String)
- JSONB columns (currently stored as String for SQLite compatibility)
- Array columns (categories on BrandProfile currently a separate relation)
- Full-text search indexes (deferred to Meilisearch)

### 3.3 Service Layer Stubs

| Service | File | Current State |
|---------|------|---------------|
| API Client | `services/api/client.ts` | `apiFetch()` function + `api` object — stub, no real backend URL |
| Auth | `services/auth/index.ts` | Stub — wraps NextAuth, no backend integration |
| Storage | `services/storage/index.ts` | Working — localStorage wrapper with `get/set/remove` + `STORAGE_KEYS` |
| Upload | `services/upload/index.ts` | Stub — no real upload logic |
| Analytics | `services/analytics/index.ts` | Working — `track()`, `screenViewed()`, `videoViewed()`, `productTapped()`, `follow()` — logs to console in dev |
| Links | `services/links/index.ts` | Working — `openExternal()` + re-exports `useShare` |
| Notification | `services/notification/index.ts` | Stub — no backend |
| Moderation | `services/moderation/index.ts` | Stub — no backend |

---

## 4. Target Backend Architecture

### 4.1 NestJS Modular Monolith

```
┌──────────────────────────────────────────────────────────────┐
│                      NestJS Application                      │
│                                                              │
│  ┌─────────────────────────────────────────────────────────┐ │
│  │                    Global Modules                        │ │
│  │  ConfigModule · PrismaModule · RedisModule · QueueModule │ │
│  └─────────────────────────────────────────────────────────┘ │
│                                                              │
│  ┌──────────┐ ┌──────────┐ ┌──────────┐ ┌──────────────────┐ │
│  │  Auth    │ │  User    │ │  Video   │ │  Feed            │ │
│  │  Module  │ │  Module  │ │  Module  │ │  Module          │ │
│  └──────────┘ └──────────┘ └──────────┘ └──────────────────┘ │
│                                                              │
│  ┌──────────┐ ┌──────────┐ ┌──────────┐ ┌──────────────────┐ │
│  │  Search  │ │  Notif   │ │  Moder   │ │  Upload          │ │
│  │  Module  │ │  Module  │ │  Module  │ │  Module          │ │
│  └──────────┘ └──────────┘ └──────────┘ └──────────────────┘ │
│                                                              │
│  ┌──────────┐ ┌──────────┐                                   │
│  │  Analyt  │ │  Admin   │                                   │
│  │  Module  │ │  Module  │                                   │
│  └──────────┘ └──────────┘                                   │
│                                                              │
│  ┌─────────────────────────────────────────────────────────┐ │
│  │              Cross-Cutting Concerns                     │ │
│  │  Guards · Interceptors · Pipes · Filters · Middleware   │ │
│  └─────────────────────────────────────────────────────────┘ │
└──────────────────────────────────────────────────────────────┘
         │              │              │
         ▼              ▼              ▼
┌────────────┐  ┌────────────┐  ┌────────────┐
│ PostgreSQL │  │   Redis    │  │ Meilisearch │
│  (Prisma)  │  │ (cache+MQ) │  │  (search)   │
└────────────┘  └────────────┘  └────────────┘
                       │
                       ▼
              ┌────────────────┐
              │  Bunny Storage  │
              │  + Bunny CDN    │
              └────────────────┘
```

### 4.2 Why Modular Monolith

| Factor | Modular Monolith | Microservices |
|--------|-----------------|---------------|
| Development speed | Fast (single deploy) | Slower (N deploys) |
| Operational complexity | Low | High (service mesh, tracing) |
| Data consistency | Transactional (single DB) | Eventual (saga/outbox) |
| Scaling | Whole app scales together | Per-service scaling |
| Team size | Works with 2-5 engineers | Needs 8+ (one team per service) |
| Split cost | High later, zero now | High now, zero later |

**Decision:** Start as a modular monolith. Module boundaries MUST be enforced via NestJS dependency rules: a module MAY only import another module's public API (controller + service interface), never its internal repository or DTOs.

### 4.3 Split Trigger

A module MUST be extracted to a microservice when ANY of the following are true:

- p95 latency for its primary operation exceeds 500ms for 3 consecutive days
- It needs independent scaling (e.g., video processing is CPU-heavy, feed is memory-heavy)
- It needs a different release cadence than the core
- Team ownership splits (different team owns the module)

---

## 5. Module Decomposition

### 5.1 Module Ownership Matrix

| Module | Owns | Prisma Models | Does NOT Touch |
|--------|------|---------------|----------------|
| AuthModule | Login, register, token refresh, OAuth | User (auth fields), Account, Session, VerificationToken | Video, Feed logic |
| UserModule | Profile CRUD, follow/unfollow, creator/brand profiles | User (profile fields), CreatorProfile, BrandProfile, Follow | Auth tokens, Video processing |
| VideoModule | Video CRUD, product links, engagement (like/save/comment) | Video, ProductLink, Like, Save, Comment | Feed ranking, Search indexing |
| FeedModule | Feed ranking, pagination, personalization | (reads Video, Follow — read-only) | Video CRUD, Auth |
| SearchModule | Search index sync, query, auto-suggest | (owns Meilisearch index, reads all searchable entities) | Video CRUD directly |
| NotificationModule | Create, list, mark-read, push delivery | Notification | Video, User (listens to events) |
| ModerationModule | Report CRUD, review queue, strikes, bans | Report, AuditLog | Feed ranking |
| UploadModule | Presigned URLs, upload validation, post-upload trigger | Video (status updates) | Feed, Search (triggers events) |
| AnalyticsModule | Event ingestion, aggregation | (writes to analytics store, reads for dashboard) | User PII |
| AdminModule | Dashboard, user management, CMS, settings | CmsPage, AppSetting, AuditLog (reads all for dashboard) | Direct video processing |

### 5.2 Module Detail: AuthModule

```
AuthModule/
├── auth.module.ts
├── controllers/
│   └── auth.controller.ts        # POST /auth/register, POST /auth/login, POST /auth/refresh, POST /auth/logout
├── services/
│   ├── auth.service.ts           # Core auth logic
│   ├── token.service.ts          # JWT issue, verify, refresh
│   └── oauth.service.ts          # Google OAuth flow
├── guards/
│   ├── jwt-auth.guard.ts         # Validates access token
│   └── optional-auth.guard.ts    # Attaches user if token present, doesn't block
├── strategies/
│   ├── jwt.strategy.ts           # Passport JWT strategy
│   └── google.strategy.ts        # Passport Google OAuth strategy
├── dto/
│   ├── register.dto.ts
│   ├── login.dto.ts
│   └── token-response.dto.ts
└── interfaces/
    └── jwt-payload.interface.ts
```

### 5.3 Module Detail: VideoModule

```
VideoModule/
├── video.module.ts
├── controllers/
│   ├── video.controller.ts       # GET /videos/:id, POST /videos, PATCH /videos/:id, DELETE /videos/:id
│   └── engagement.controller.ts   # POST /videos/:id/like, DELETE /videos/:id/like, POST /videos/:id/save, POST /videos/:id/comments
├── services/
│   ├── video.service.ts          # CRUD operations
│   ├── engagement.service.ts     # Like, save, comment logic
│   └── video-stats.service.ts     # Counter updates (denormalized counts)
├── dto/
│   ├── create-video.dto.ts
│   ├── update-video.dto.ts
│   ├── create-comment.dto.ts
│   └── video-response.dto.ts
└── events/
    └── video-events.publisher.ts  # Publishes VideoPublished, VideoLiked, CommentPosted
```

### 5.4 Module Detail: FeedModule

```
FeedModule/
├── feed.module.ts
├── controllers/
│   └── feed.controller.ts        # GET /feed?cat=&cursor=
├── services/
│   ├── feed.service.ts           # Orchestrates ranking + pagination
│   ├── feed-ranking.service.ts   # Scoring algorithm
│   ├── feed-cache.service.ts     # Redis cache layer
│   └── feed-personalization.service.ts  # For-you ranking (future)
├── strategies/
│   ├── trending.strategy.ts      # Trending score
│   ├── recent.strategy.ts        # Chronological
│   ├── following.strategy.ts     # Only followed creators
│   └── for-you.strategy.ts       # Personalized (placeholder in Phase 1)
└── dto/
    └── feed-response.dto.ts
```

### 5.5 Module Detail: UploadModule

```
UploadModule/
├── upload.module.ts
├── controllers/
│   └── upload.controller.ts      # POST /upload/presign, POST /upload/complete
├── services/
│   ├── upload.service.ts         # Presigned URL generation, validation
│   ├── upload-complete.service.ts  # Post-upload processing trigger
│   └── bunny-storage.service.ts  # Bunny Storage API client
├── validators/
│   ├── file-validator.ts          # MIME type, size, duration
│   └── virus-scan.service.ts      # ClamAV integration (optional in dev)
└── jobs/
    ├── process-video.producer.ts  # Enqueue video processing job
    └── process-video.consumer.ts   # Worker: compress, thumbnail, metadata, HLS
```

---

## 6. Request Lifecycle

### 6.1 Standard Request Flow

```
Client (browser)
    │
    │ HTTPS request with Authorization: Bearer <jwt>
    ▼
Next.js API Route (BFF)
    │
    │ Forward with Bearer token
    ▼
NestJS Controller
    │
    │ Guard: JwtAuthGuard validates token
    │ Pipe: ZodValidationPipe validates DTO
    ▼
Service Layer
    │
    │ Cache check (Redis) → if hit, return
    │ Prisma query (PostgreSQL)
    │ Cache write (Redis)
    ▼
Response Interceptor
    │
    │ Transform to DTO shape
    │ Audit log (if write operation)
    ▼
Client receives JSON response
```

### 6.2 Feed Request (with caching)

```
GET /api/v1/feed?cat=all&cursor=abc

1. JwtAuthGuard → attach userId to request
2. FeedController → calls FeedService.getFeed(userId, cat, cursor)
3. FeedService:
   a. Check Redis cache key "feed:all:abc" → HIT? return cached
   b. MISS → query PostgreSQL for next 10 videos ordered by ranking score
   c. FeedRankingService calculates score per video
   d. Write result to Redis cache (TTL: 30s)
   e. Return DTO
4. LoggingInterceptor → log request duration, cache hit/miss
```

### 6.3 Like Mutation (with event publishing)

```
POST /api/v1/videos/v1/like

1. JwtAuthGuard → userId = "u1"
2. ValidationPipe → validate videoId
3. EngagementService.like(userId, videoId):
   a. Check if Like exists (unique constraint: [userId, videoId])
   b. If exists → idempotent return (already liked)
   c. If not → INSERT into likes table
   d. UPDATE videos SET like_count = like_count + 1 WHERE id = videoId
   e. PUBLISH event "video.liked" { userId, videoId, timestamp }
   f. Invalidate Redis cache: "feed:all:*"
4. NotificationModule listens to "video.liked" event:
   a. Create Notification record for video owner
   b. Enqueue push notification job
5. AnalyticsModule listens to "video.liked" event:
   a. Increment engagement counter
6. Return { liked: true, likeCount: newCount }
```

---

## 7. Feed Engine Design

### 7.1 Feed Types

| Feed | Sorting | Cache TTL | Personalized |
|------|---------|-----------|-------------|
| For You (all) | Trending score (default) | 30s | Future |
| Trending | Trending score, last 7 days | 60s | No |
| Recent | CreatedAt DESC | 10s | No |
| Following | CreatedAt DESC, creators user follows | 15s | Yes |
| Category | Trending score within category | 60s | No |

### 7.2 Trending Score Formula

```
score = (likes × 1.0)
      + (comments × 2.0)
      + (saves × 3.0)
      + (shares × 2.5)
      + (views × 0.1)
      / ageHours^0.5
```

**Rationale:**
- Saves weighted highest (3.0) — saving indicates intent to purchase, the strongest commercial signal
- Comments (2.0) — engagement depth
- Shares (2.5) — viral reach signal
- Likes (1.0) — lowest-friction engagement
- Views (0.1) — volume signal but easily gamed
- `ageHours^0.5` — time decay. Square root (not linear) so a video that is 4 hours old is not 4× penalized vs a 1-hour-old video; it's 2× penalized. This prevents fresh-but-mediocre videos from permanently dominating.

### 7.3 Implementation

```typescript
// feed-ranking.service.ts

function calculateTrendingScore(video: VideoWithStats): number {
  const ageHours = (Date.now() - video.createdAt.getTime()) / 3_600_000;
  const decay = Math.sqrt(Math.max(ageHours, 0.5)); // floor at 30min to avoid div by ~0

  const engagement =
    video.likeCount * 1.0 +
    video.commentCount * 2.0 +
    video.saveCount * 3.0 +
    video.shareCount * 2.5 +
    video.viewCount * 0.1;

  return engagement / decay;
}
```

### 7.4 Pagination (Cursor-Based)

```
GET /api/v1/feed?cat=all&cursor=eyJpZCI6InYxIiwicyI6MTIzNDU2fQ==

Response:
{
  "data": [ { "id": "v2", ... }, { "id": "v3", ... } ],
  "nextCursor": "eyJpZCI6InYzIiwicyI6OTg3NjU0fQ==",
  "hasMore": true
}
```

- Cursor is base64-encoded JSON: `{ "id": "lastVideoId", "s": lastScore }`
- Next page: `WHERE score < lastScore OR (score = lastScore AND id < lastVideoId)`
- This is stable even if new videos are inserted between page fetches (unlike OFFSET pagination)
- Cursor MUST be opaque to the client — no client-side parsing

### 7.5 Deduplication

- If a user has seen video V1 in the last 24 hours, it MUST NOT appear again in the same feed session
- Tracked via Redis: `seen:userId → SET of videoIds` (TTL: 24h)
- Feed service excludes seen IDs from the query

### 7.6 Cold Start

New videos (created within 1 hour) with zero engagement MUST get a boost:

```
if (ageHours < 1 && engagement === 0) {
  score = baselineScore * 0.5;  // Half the median trending score
}
```

This gives new content a chance to accrue engagement. Without it, the feed would be dominated by old videos indefinitely.

### 7.7 Caching Layers

```
┌──────────────────────────────────────────────────┐
│  Layer 1: Edge Cache (Bunny CDN)                │
│  Key: /api/v1/feed?cat=all                       │
│  TTL: 5s (very short — feed must be fresh)      │
│  Vary by: nothing (same feed for all anon users)│
├──────────────────────────────────────────────────┤
│  Layer 2: Redis Cache                           │
│  Key: feed:{category}:{cursorHash}              │
│  TTL: 30s                                       │
│  Invalidation: on new video publish, on like    │
├──────────────────────────────────────────────────┤
│  Layer 3: PostgreSQL                            │
│  Query: SELECT ... ORDER BY score DESC           │
│  Index: idx_videos_status_created (for recent)  │
│  Materialized view: trending_videos (refresh 1m) │
└──────────────────────────────────────────────────┘
```

### 7.8 Cache Invalidation

| Event | Cache Keys to Invalidate |
|-------|-------------------------|
| Video published | `feed:*` (all categories, the video may appear in any) |
| Video deleted | `feed:*`, `feed:video:{videoId}` |
| Video liked | `feed:*` (counter change affects ranking) |
| Video reported (and removed) | `feed:*`, `feed:video:{videoId}` |
| Category changed | `feed:{oldCat}:*`, `feed:{newCat}:*` |

Invalidation MUST use Redis `SCAN` + `DEL` (not `KEYS`, which blocks). For high-frequency invalidation (likes), a short TTL is preferred over explicit invalidation — the cache expires naturally within 30s.

---

## 8. Search Architecture

### 8.1 Meilisearch Index Design

| Index | Primary Key | Searchable Attributes | Filterable | Sortable |
|-------|-------------|-----------------------|------------|----------|
| videos | id | title, description, caption, creatorName, brandName, tags | categoryId, status, contentType | createdAt, trendingScore |
| creators | id | displayName, username, bio | categoryId, verified | followerCount |
| brands | id | brandName, description | categoryId, verified | followerCount |
| products | id | title, brand, tags | brandId, price | price, rating |

### 8.2 Index Synchronization

Meilisearch indexes MUST be kept in sync with PostgreSQL via event-driven updates:

| Database Event | Meilisearch Action |
|---------------|-------------------|
| Video published (status → PUBLISHED) | ADD document to `videos` index |
| Video updated (title, description) | UPDATE document |
| Video deleted | DELETE document |
| Creator profile updated | UPDATE document in `creators` + update `videos` index (denormalized creatorName) |
| Brand profile updated | Same pattern |

### 8.3 Search Query

```
GET /api/v1/search?q=anc+earbuds&index=videos&page=1&limit=20&filter=categoryId:tech

Meilisearch query:
{
  "q": "anc earbuds",
  "filter": "categoryId = 'tech'",
  "limit": 20,
  "offset": 0,
  "attributesToRetrieve": ["id", "title", "thumbnailUrl", "creatorName", "likeCount"],
  "attributesToHighlight": ["title"],
  "highlightPreTag": "<mark>",
  "highlightPostTag": "</mark>"
}
```

### 8.4 Ranking Rules (Meilisearch)

Default ranking order:
1. **Exactness** — exact phrase match ranks higher
2. **Words** — more query terms matched = higher
3. **Typo** — fewer typos = higher
5. **Proximity** — terms closer together = higher
6. **Attribute** — title match > description match
7. **Custom** (sort) — `trendingScore:desc` as tiebreaker

### 8.5 Auto-Suggest

```
GET /api/v1/search/suggest?q=anc

→ ["ANC earbuds", "ANC headphones", "ANC gaming headset"]
```

Implementation: Meilisearch `search` with `limit: 5` on a dedicated `search_suggestions` index containing product titles and popular search terms.

### 8.6 Trending Searches

Tracked via analytics: every search query is logged. The top 10 most frequent queries in the last 24 hours are cached in Redis (`trending:searches` key, TTL: 1h, refreshed by a cron job).

---

## 9. Upload Pipeline

### 9.1 Flow

```
Client                    Next.js BFF              NestJS                  Bunny Storage
  │                          │                       │                        │
  │ 1. POST /upload/presign  │                       │                        │
  │  (filename, type, size)  │                       │                        │
  │─────────────────────────>│──────────────────────>│                        │
  │                          │                       │ 2. Validate file       │
  │                          │                       │    (type, size, dur)   │
  │                          │                       │ 3. Generate presigned  │
  │                          │                       │    URL (Bunny Storage) │
  │                          │                       │───────────────────────>│
  │                          │                       │<───────────────────────│
  │                          │                       │    presigned URL       │
  │  4. Return presigned URL │<──────────────────────│                        │
  │<─────────────────────────│                       │                        │
  │                          │                       │                        │
  │ 5. PUT file to presigned │                       │                        │
  │    URL (direct to Bunny) │                       │                        │
  │─────────────────────────────────────────────────────────────────────────>│
  │<─────────────────────────────────────────────────────────────────────────│
  │    200 OK                │                       │                        │
  │                          │                       │                        │
  │ 6. POST /upload/complete │                       │                        │
  │    (videoId, storageKey)  │                       │                        │
  │─────────────────────────>│──────────────────────>│                        │
  │                          │                       │ 7. Create Video record  │
  │                          │                       │    status: PENDING     │
  │                          │                       │ 8. Enqueue job:        │
  │                          │                       │    process-video       │
  │                          │                       │ 9. Return videoId      │
  │  10. Return videoId      │<──────────────────────│                        │
  │<─────────────────────────│                       │                        │
  │                          │                       │                        │
  │                          │            ┌──────────┴───────────────────────┐│
  │                          │            │  BullMQ Worker: process-video    ││
  │                          │            │                                   ││
  │                          │            │  a. Download from Bunny Storage   ││
  │                          │            │  b. ffprobe: validate duration≤60s││
  │                          │            │  c. ffmpeg: generate thumbnail     ││
  │                          │            │  d. ffmpeg: generate 3s preview    ││
  │                          │            │  e. ffmpeg: transcode HLS variants ││
  │                          │            │     (240p, 480p, 720p)            ││
  │                          │            │  f. Upload HLS to Bunny Storage   ││
  │                          │            │  g. Update Video: status=PUBLISHED ││
  │                          │            │  h. Index in Meilisearch           ││
  │                          │            │  i. Invalidate feed cache          ││
  │                          │            │  j. Notify followers               ││
  │                          │            └───────────────────────────────────┘│
```

### 9.2 Validation Rules

| Rule | Value | Failure Action |
|------|-------|----------------|
| Max file size | 100 MB | Reject with 413 |
| Allowed MIME types | video/mp4, video/quicktime, video/webm | Reject with 415 |
| Max duration | 60 seconds | Reject in processing job, set status=REJECTED |
| Min resolution | 720×1280 (portrait) | Reject in processing job |
| Allowed video codecs | H.264, H.265 | Reject in processing job |
| Audio codec | AAC | Reject in processing job |

### 9.3 HLS Transcoding

The video processing worker generates HLS adaptive bitrate streams:

```
output/
├── master.m3u8          # Master playlist (variant selection)
├── 240p/
│   ├── playlist.m3u8
│   └── segment_0.ts ... segment_N.ts
├── 480p/
│   ├── playlist.m3u8
│   └── segment_0.ts ... segment_N.ts
└── 720p/
    ├── playlist.m3u8
    └── segment_0.ts ... segment_N.ts
```

ffmpeg command (simplified):
```bash
ffmpeg -i input.mp4 \
  -filter_complex \
  "[v:0]split=3[v1][v2][v3]; \
   [v1]scale=w=426:h=240[v240]; \
   [v2]scale=w=852:h=480[v480]; \
   [v3]scale=w=1280:h=720[v720]" \
  -map "[v240]" -c:v:0 libx264 -b:v:0 400k \
  -map "[v480]" -c:v:1 libx264 -b:v:1 1000k \
  -map "[v720]" -c:v:2 libx264 -b:v:2 2500k \
  -map a:0 -map a:0 -map a:0 -c:a aac -b:a 128k \
  -f hls -hls_time 2 -hls_playlist_type vod \
  -master_pl_name master.m3u8 \
  -var_stream_map "v:0,a:0 v:1,a:0 v:2,a:0" \
  -hls_segment_filename "%v/segment_%03d.ts" \
  output/%v/playlist.m3u8
```

---

## 10. Video Processing Service

### 10.1 Processing Stages

| Stage | Tool | Output | Timeout |
|-------|------|--------|---------|
| Validate | ffprobe | Duration, resolution, codec | 10s |
| Thumbnail | ffmpeg | 1 JPEG at 1s timestamp | 15s |
| Preview | ffmpeg | 3s MP4 GIF-like preview | 15s |
| Metadata | ffprobe | Duration, bitrate, resolution, codec | 10s |
| Transcode | ffmpeg | HLS variants (240p, 480p, 720p) | 120s |
| Upload | Bunny Storage API | CDN URLs | 60s |
| Index | Meilisearch API | Searchable document | 5s |

### 10.2 Job Definition

```typescript
// process-video.consumer.ts

@Processor("video-processing")
export class VideoProcessingConsumer {
  constructor(
    private readonly prisma: PrismaService,
    private readonly meilisearch: MeilisearchService,
    private readonly redis: RedisService,
    private readonly eventBus: EventBus,
  ) {}

  @Process({ name: "process-video", concurrency: 3 })
  async process(job: Job<{ videoId: string; storageKey: string }>) {
    const { videoId, storageKey } = job.data;

    // 1. Download
    const localPath = await this.downloadFromBunny(storageKey);

    // 2. Validate
    const metadata = await this.ffprobe(localPath);
    if (metadata.duration > 60) {
      await this.rejectVideo(videoId, "Duration exceeds 60 seconds");
      return;
    }

    // 3. Thumbnail
    const thumbnailUrl = await this.generateThumbnail(localPath, videoId);

    // 4. Transcode HLS
    const hlsUrl = await this.transcodeHLS(localPath, videoId);

    // 5. Update database
    await this.prisma.video.update({
      where: { id: videoId },
      data: {
        status: "PUBLISHED",
        videoUrl: hlsUrl,
        thumbnailUrl,
        duration: Math.round(metadata.duration),
      },
    });

    // 6. Index in Meilisearch
    await this.meilisearch.addDocument("videos", videoDocument);

    // 7. Invalidate feed cache
    await this.redis.delPattern("feed:*");

    // 8. Publish event
    await this.eventBus.publish("video.published", { videoId });

    // 9. Cleanup
    await this.cleanupLocal(localPath);
  }
}
```

### 10.3 Retry Policy

- Max attempts: 3
- Backoff: exponential (10s, 30s, 90s)
- On final failure: set video status = FAILED, notify creator
- Idempotency: job checks if video is already PUBLISHED before processing

---

## 11. Notification System

### 11.1 Notification Types

| Type | Trigger | Recipient | Channel |
|------|---------|-----------|--------|
| `LIKE` | Someone likes your video | Video creator | In-app + Push (batched) |
| `COMMENT` | Someone comments on your video | Video creator | In-app + Push |
| `FOLLOW` | Someone follows you | User being followed | In-app + Push |
| `MENTION` | You're mentioned in a comment | Mentioned user | In-app + Push |
| `REPORT` | Your video is reported | Video creator (if action taken) | In-app only |
| `MODERATION` | Your video is approved/rejected | Video creator | In-app + Push |
| `ANNOUNCEMENT` | Admin sends broadcast | All users | In-app only |

### 11.2 Event-Driven Flow

```
EngagementService.like(userId, videoId)
    │
    │ Publishes domain event
    ▼
EventBus → "video.liked" { userId, videoId, timestamp }
    │
    ├──> NotificationModule.onVideoLiked()
    │       │
    │       ├── Create Notification record (PostgreSQL)
    │       ├── Enqueue push notification job (BullMQ)
    │       └── Emit WebSocket event (if user online)
    │
    └──> AnalyticsModule.onVideoLiked()
            └── Increment engagement counter
```

### 11.3 Push Notification (Batching)

To avoid notification spam when a video gets many likes rapidly:

- Like notifications are batched: if user receives 5+ likes within 2 minutes, send ONE notification: "5 people liked your video"
- Comment and follow notifications are sent immediately (they are less frequent)
- Batching is implemented via a BullMQ delayed job: the first like creates a job with 2-minute delay. If more likes arrive, the job payload is updated. When the job fires, it aggregates.

### 11.4 WebSocket (Real-Time)

For the activity page and notification badge, a WebSocket connection delivers real-time updates:

```
Client connects → wss://api.shristy.app/ws?token=<jwt>
    │
    │ Server validates JWT
    │ Server joins room: "user:{userId}"
    ▼
On event (e.g., new like):
    Server emits → { type: "notification", data: { ...notification } }
    to room "user:{userId}"
```

- Connection MUST be authenticated (JWT in query param or header)
- Connection MUST heartbeat every 30s to detect dead connections
- On disconnect, client MUST auto-reconnect with exponential backoff (1s, 2s, 4s, 8s, max 30s)

### 11.5 Notification Model

```typescript
interface Notification {
  id: string;
  userId: string;          // recipient
  type: "LIKE" | "COMMENT" | "FOLLOW" | "MENTION" | "REPORT" | "MODERATION" | "ANNOUNCEMENT";
  title: string;
  body?: string;
  data?: Record<string, string>;  // { videoId, actorId, ... }
  isRead: boolean;
  createdAt: Date;
}
```

---

## 12. Moderation Service

### 12.1 Report Flow

```
User reports video
    │
    ▼
POST /api/v1/reports
    │
    ▼
ModerationModule.createReport()
    │
    ├── Create Report record (status: OPEN)
    ├── If report count for video > threshold (5 reports in 1h):
    │   ├── Auto-hide video (status: UNDER_REVIEW)
    │   └── Create moderation task
    └── Notify moderators (WebSocket + push)
    │
    ▼
Moderator reviews in Admin Panel
    │
    ├── Approve → status: PUBLISHED, report: DISMISSED
    ├── Remove → status: REMOVED, report: RESOLVED
    │            └── Strike creator's account
    └── Escalate → status: ESCALATED, notify Super Admin
```

### 12.2 Strike System

| Strike | Action | Duration |
|--------|--------|----------|
| 1st | Warning notification | Permanent record |
| 2nd | Temporary upload suspension | 7 days |
| 3rd | Account suspension | 30 days |
| 4th | Permanent ban | Indefinite |

Strikes expire after 90 days of good behavior (no new reports that result in action).

### 12.3 Appeal Workflow

```
Creator receives strike notification
    │
    ▼
POST /api/v1/appeals
    │
    ├── Create appeal record
    ├── Status: PENDING
    └── Notify Super Admin
    │
    ▼
Super Admin reviews appeal
    │
    ├── Approve → strike removed, video restored
    └── Deny → strike upheld, appeal: REJECTED
```

### 12.4 Audit Trail

Every moderation action MUST be logged in AuditLog:

```typescript
interface AuditLog {
  id: string;
  userId: string;       // who performed the action
  action: string;       // "video.removed", "user.suspended", "report.resolved"
  entity: string;       // "video", "user", "report"
  entityId: string;
  metadata: string;     // JSON: { reason, strikeCount, previousStatus }
  createdAt: Date;
}
```

---

## 13. Background Jobs

### 13.1 Job Registry

| Job Name | Queue | Trigger | Concurrency | Retry | Timeout | Idempotency |
|----------|-------|---------|-------------|-------|---------|-------------|
| `process-video` | video-processing | Upload complete | 3 | 3 (exp) | 180s | Check video status before processing |
| `generate-thumbnail` | video-processing | After ffprobe | 3 | 2 | 15s | Check if thumbnail exists |
| `send-notification` | notifications | Domain event | 10 | 3 | 10s | Notification ID (dedup) |
| `send-push` | notifications | Notification created | 10 | 2 | 10s | FCM message ID |
| `index-video` | search-index | Video published | 5 | 3 | 5s | Meilisearch upsert |
| `deindex-video` | search-index | Video deleted | 5 | 3 | 5s | Meilisearch delete |
| `invalidate-feed` | cache | Video published/liked | 5 | 2 | 5s | Redis SCAN pattern |
| `refresh-trending` | cron | Every 1 minute | 1 | 1 | 30s | Replace materialized view |
| `cleanup-expired-sessions` | maintenance | Daily at 3:00 AM | 1 | 1 | 60s | Batch delete |
| `analytics-aggregate` | analytics | Every 5 minutes | 1 | 2 | 60s | Time bucket key |
| `send-daily-digest` | notifications | Daily at 9:00 AM | 1 | 2 | 300s | Date + userId |
| `expire-strikes` | maintenance | Daily at midnight | 1 | 1 | 60s | Strike ID + date |

### 13.2 Dead Letter Queue

Jobs that exhaust all retries are moved to a dead letter queue (DLQ):

- DLQ name: `{original-queue}:dlq`
- DLQ jobs MUST be visible in the admin panel
- Admin can re-queue or discard DLQ jobs
- DLQ jobs MUST trigger a Sentry alert (or equivalent)

### 13.3 Job Monitoring

- Queue depth MUST be monitored (Prometheus metric: `queue_depth{queue="..."}`)
- Alert when depth > 100 for any queue
- Alert when job failure rate > 5% in a 5-minute window
- Alert when DLQ has new entries

---

## 14. Caching Strategy

### 14.1 Redis Key Namespace Design

```
shristy:
├── feed:{category}:{cursorHash}           TTL: 30s    # Feed pages
├── feed:video:{videoId}                    TTL: 60s    # Single video detail
├── profile:creator:{creatorId}             TTL: 120s   # Creator profile
├── profile:brand:{brandId}                 TTL: 120s   # Brand profile
├── profile:me:{userId}                     TTL: 60s    # Own profile
├── search:{index}:{queryHash}              TTL: 30s    # Search results
├── search:suggest:{prefix}                 TTL: 300s   # Auto-suggest
├── trending:searches                       TTL: 3600s  # Trending searches
├── trending:videos                         TTL: 60s    # Trending videos list
├── seen:{userId}                           TTL: 86400s # Seen video IDs (dedup)
├── rate:{userId}:{endpoint}                TTL: 60s    # Rate limit counters
├── session:{sessionToken}                  TTL: 1800s  # Session cache
├── otp:{email}                             TTL: 300s   # Email OTP
└── lock:{resource}                         TTL: 10s    # Distributed locks
```

### 14.2 Cache Patterns

| Pattern | Use Case | Implementation |
|---------|----------|----------------|
| Cache-aside | Feed, search, profile | Read cache → miss → read DB → write cache → return |
| Write-through | Video status (critical) | Write DB + write cache in same operation |
| Write-invalidate | Counter updates (likes) | Write DB → delete cache key (let next read repopulate) |
| TTL-based | All caches | Every cache key has a TTL as safety net |
| Cache stampede prevention | Feed (high read) | `SET NX` lock before DB read; other requests wait |

### 14.3 Cache Stampede Prevention

```typescript
async function getCached<T>(key: string, ttl: number, loader: () => Promise<T>): Promise<T> {
  const cached = await redis.get(key);
  if (cached) return JSON.parse(cached);

  const lockKey = `lock:${key}`;
  const acquired = await redis.set(lockKey, "1", "NX", "EX", 10);
  if (!acquired) {
    await sleep(100);
    return getCached(key, ttl, loader); // Retry
  }

  try {
    const data = await loader();
    await redis.set(key, JSON.stringify(data), "EX", ttl);
    return data;
  } finally {
    await redis.del(lockKey);
  }
}
```

---

## 15. Event-Driven Communication

### 15.1 Domain Events

| Event | Publisher | Subscribers | Payload |
|-------|-----------|-------------|---------|
| `video.published` | UploadModule | FeedModule (invalidate), SearchModule (index), NotificationModule (notify followers) | `{ videoId, creatorId, categoryId, timestamp }` |
| `video.deleted` | VideoModule | SearchModule (deindex), FeedModule (invalidate) | `{ videoId, timestamp }` |
| `video.liked` | VideoModule | NotificationModule, AnalyticsModule | `{ userId, videoId, timestamp }` |
| `video.saved` | VideoModule | AnalyticsModule | `{ userId, videoId, timestamp }` |
| `comment.posted` | VideoModule | NotificationModule, AnalyticsModule | `{ commentId, userId, videoId, timestamp }` |
| `user.followed` | UserModule | NotificationModule, AnalyticsModule | `{ followerId, followingId, timestamp }` |
| `report.submitted` | ModerationModule | NotificationModule (moderators) | `{ reportId, videoId, reason, timestamp }` |
| `video.removed` | ModerationModule | SearchModule (deindex), FeedModule (invalidate), NotificationModule (creator) | `{ videoId, reason, timestamp }` |

### 15.2 Event Schema

```typescript
interface DomainEvent<T extends string, P> {
  id: string;          // Event ID (UUID for idempotency)
  type: T;             // Event type
  aggregateId: string; // Entity the event concerns
  payload: P;           // Event-specific data
  timestamp: string;   // ISO 8601
  version: number;     // Schema version
}
```

### 15.3 Implementation (Redis Pub/Sub)

```typescript
// event-bus.ts

@Injectable()
export class EventBus {
  constructor(private readonly redis: Redis) {}

  async publish(type: string, payload: unknown): Promise<void> {
    const event: DomainEvent<string, unknown> = {
      id: randomUUID(),
      type,
      aggregateId: (payload as any).videoId ?? (payload as any).userId ?? "",
      payload,
      timestamp: new Date().toISOString(),
      version: 1,
    };
    await this.redis.publish(`events:${type}`, JSON.stringify(event));
  }

  subscribe(type: string, handler: (event: DomainEvent<string, unknown>) => Promise<void>): void {
    this.redis.subscribe(`events:${type}`);
    this.redis.on("message", async (_channel, message) => {
      const event = JSON.parse(message);
      try {
        await handler(event);
      } catch (err) {
        logger.error(`Event handler failed for ${type}`, err);
        // Dead letter: write to failed_events table
      }
    });
  }
}
```

### 15.4 At-Least-Once Delivery

- Events MUST be delivered at least once
- Subscribers MUST be idempotent (check if already processed using event ID)
- If a subscriber fails, the event is retried up to 3 times
- Failed events are written to a `failed_events` table for manual retry

---

## 16. Error Handling

### 16.1 Error Response Format

All API errors MUST follow a consistent format:

```json
{
  "error": {
    "code": "VALIDATION_ERROR",
    "message": "Caption is required",
    "details": [
      { "field": "caption", "message": "Caption is required" }
    ],
    "requestId": "req_abc123"
  }
}
```

### 16.2 Error Codes

| Code | HTTP Status | Meaning |
|------|-------------|---------|
| `VALIDATION_ERROR` | 400 | Request body/query failed validation |
| `UNAUTHORIZED` | 401 | No token or invalid token |
| `FORBIDDEN` | 403 | Token valid but insufficient permissions |
| `NOT_FOUND` | 404 | Resource does not exist |
| `CONFLICT` | 409 | Duplicate resource or state conflict |
| `RATE_LIMITED` | 429 | Too many requests |
| `PAYLOAD_TOO_LARGE` | 413 | Upload exceeds size limit |
| `UNSUPPORTED_MEDIA_TYPE` | 415 | File type not allowed |
| `INTERNAL_ERROR` | 500 | Unhandled server error |
| `SERVICE_UNAVAILABLE` | 503 | Downstream service down (Redis, DB, Meilisearch) |

### 16.3 Global Exception Filter

```typescript
// global-exception.filter.ts

@Catch()
export class GlobalExceptionFilter implements ExceptionFilter {
  catch(exception: unknown, host: ArgumentsHost) {
    const ctx = host.switchToHttp();
    const response = ctx.getResponse();
    const request = ctx.getRequest();
    const requestId = request.id ?? randomUUID();

    let status = 500;
    let code = "INTERNAL_ERROR";
    let message = "An unexpected error occurred";
    let details: unknown[] | undefined;

    if (exception instanceof ZodError) {
      status = 400;
      code = "VALIDATION_ERROR";
      message = "Request validation failed";
      details = exception.errors;
    } else if (exception instanceof HttpException) {
      status = exception.getStatus();
      const res = exception.getResponse() as any;
      code = res.code ?? "ERROR";
      message = res.message ?? exception.message;
    } else if (exception instanceof Prisma.PrismaClientKnownRequestError) {
      if (exception.code === "P2002") {
        status = 409;
        code = "CONFLICT";
        message = "Resource already exists";
      } else if (exception.code === "P2025") {
        status = 404;
        code = "NOT_FOUND";
        message = "Resource not found";
      }
    }

    // Log all 5xx errors
    if (status >= 500) {
      logger.error({ exception, requestId, path: request.url });
      // Send to Sentry
    }

    response.status(status).json({
      error: { code, message, details, requestId },
    });
  }
}
```

### 16.4 Dead Letter Queue

For background jobs that exhaust retries:

```
Job fails 3 times
    │
    ▼
BullMQ moves to dead-letter queue: {queue}:dlq
    │
    ▼
Sentry alert fires
    │
    ▼
Admin views DLQ in admin panel
    │
    ├── Re-queue (with updated parameters)
    └── Discard (acknowledge failure)
```

---

## 17. Constraints & Trade-offs

### 17.1 Modular Monolith vs Microservices

**Decision:** Modular monolith for Phase 1.

**Trade-off:** If a single module needs to scale independently (e.g., video processing is CPU-bound), the whole application must scale. Mitigation: use a separate worker process for BullMQ consumers — the web tier scales for HTTP traffic, the worker tier scales for job processing, but they share the same codebase.

### 17.2 Redis Pub/Sub vs Kafka

**Decision:** Redis Pub/Sub for domain events.

**Trade-off:** Redis Pub/Sub is fire-and-forget — if a subscriber is down, events are lost. Mitigation: implement the transactional outbox pattern — write events to an `outbox` table in the same DB transaction as the business operation, then a relay process publishes them to Redis. This guarantees at-least-once delivery.

### 17.3 Meilisearch vs Elasticsearch

**Decision:** Meilisearch.

**Trade-off:** Meilisearch has fewer features (no complex aggregations, limited field boosting) but is dramatically simpler to operate (single binary, no JVM, instant indexing). For a search experience that is "find videos by product name, creator, or brand," Meilisearch is sufficient. If we need complex faceted search with price ranges and multi-level facets, we would need Elasticsearch.

### 17.4 Bunny Storage vs S3

**Decision:** Bunny Storage.

**Trade-off:** Bunny has a smaller ecosystem than S3 (fewer SDKs, less community tooling). But Bunny's integrated CDN + storage at $0.01/GB (vs S3 + CloudFront at $0.085/GB) is a 8.5× cost advantage for a video-heavy platform where bandwidth is the primary cost driver.

### 17.5 Sync vs Async Indexing

**Decision:** Async (event-driven) Meilisearch indexing.

**Trade-off:** There is a brief window (typically <1s) between a video being published and being searchable. This is acceptable — search is not the primary discovery mechanism (feed is). Synchronous indexing would add latency to the upload-complete API call.

---

## 18. Acceptance Criteria

### 18.1 Module Boundaries

- [ ] Each NestJS module has a public API (controller + service interface)
- [ ] No module imports another module's internal repository
- [ ] Shared logic is in a `shared/` module, not duplicated across modules
- [ ] Each module has its own DTOs that do not leak Prisma entity types

### 18.2 Feed Engine

- [ ] Feed returns 10 videos per page in <300ms p95
- [ ] Cursor pagination is stable (no duplicates, no skips when new videos are inserted)
- [ ] Trending score correctly decays with age (verified by unit test)
- [ ] Cold start boost applies to new videos with zero engagement
- [ ] Redis cache hit rate > 80% for feed queries

### 18.3 Upload Pipeline

- [ ] Presigned URL is generated in <100ms
- [ ] Video processing completes in <120s for a 30-second 720p video
- [ ] Thumbnail is generated within 15s of upload
- [ ] HLS variants (240p, 480p, 720p) are available after processing
- [ ] Video is searchable within 5s of processing completion
- [ ] Failed processing sets video status to FAILED and notifies creator

### 18.4 Notifications

- [ ] Like notifications are batched (5+ likes within 2 min → 1 notification)
- [ ] Comment and follow notifications are delivered immediately
- [ ] WebSocket delivers real-time updates to connected clients
- [ ] Push notifications are sent via FCM/APNs
- [ ] Unread notification count is available via API

### 18.5 Moderation

- [ ] Reports are created with status: OPEN
- [ ] Videos with 5+ reports in 1 hour are auto-hidden
- [ ] Strike system: warning → 7-day suspension → 30-day → permanent ban
- [ ] Appeals can be submitted and reviewed by Super Admin
- [ ] Every moderation action is logged in AuditLog

### 18.6 Caching

- [ ] All cache keys have a TTL
- [ ] Cache stampede prevention is implemented for feed queries
- [ ] Cache invalidation on video publish/delete is verified
- [ ] Redis memory usage is monitored and alerted

### 18.7 Error Handling

- [ ] All API errors follow the standard error response format
- [ ] 5xx errors are logged with stack trace and request ID
- [ ] Background job failures are visible in DLQ
- [ ] No unhandled promise rejections (global handler installed)

---

## Change Log

| Version | Date | Change | Author |
|---------|------|--------|--------|
| 1.0 | 2026-07-25 | Initial draft | Backend Engineering |
