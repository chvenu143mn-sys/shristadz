# TRD-001 — System Architecture

| Field | Value |
|---|---|
| Document ID | TRD-001 |
| Title | System Architecture — Shristy Video-First Product Discovery Platform |
| Status | Draft for Review |
| Version | 1.0 |
| Owner | Platform Engineering |
| Last Updated | 2026-07-25 |
| Classification | Internal — Engineering |
| Related Docs | TRD-002 Data Model, TRD-003 Video Pipeline, SRS-001 Functional Spec |

---

## 1. Purpose

This Technical Requirements Document (TRD) defines the production system architecture for **Shristy**, a video-first social commerce platform on which users discover products through short-form video reviews, demos, and tutorials produced by creators and brands. The platform is mobile-first, employs a vertical snap-scroll video feed, and in its first phase deliberately excludes checkout, cart, and payment functionality — product discovery terminates at an externally hosted product link.

The purpose of this document is threefold:

1. **Specify the target production architecture** toward which the current Phase 1 Next.js monolith MUST evolve. The Phase 1 codebase is a working vertical slice built on Next.js 14.2.15 (App Router), TypeScript 5.5, Tailwind CSS 3.4, Prisma 5.22 with SQLite, and NextAuth credentials/JWT sessions. It implements eleven routes and seventeen Prisma models. It is a delivery vehicle, not a production topology. This document defines the topology it converges to.

2. **Establish binding quality attributes and acceptance criteria** expressed in measurable terms so that engineering teams can implement, test, and validate against them. Requirements in this document use RFC 2119 keywords: **MUST**, **MUST NOT**, **SHALL**, **SHALL NOT**, **SHOULD**, **SHOULD NOT**, **MAY**. A "MUST" denotes a hard constraint; failure to satisfy it blocks release. A "SHOULD" denotes a strong recommendation with documented justification required for deviation. A "MAY" denotes an optional capability.

3. **Fix technology decisions and their rationale** so that downstream TRDs (data model, video pipeline, auth, moderation) inherit a stable substrate. Every technology choice named here is accompanied by the alternatives considered and the decision criterion.

This document is the authoritative architectural reference. Where a downstream document conflicts with this one, this document prevails until it is amended through the change-control process defined in Section 15.

---

## 2. Goals & Non-Goals

### 2.1 Phase 1 Goals (current codebase)

The Phase 1 codebase is already built and operational. Its goals are:

- Deliver a single-deployment Next.js application serving the full user-facing surface (feed, discover, upload, profile, activity, creator profile, brand profile) plus authentication (login, onboarding).
- Implement the "Slate & Signal" design system — dark-first with background `#0B0C0E`, surface `#141518`, accent `#3ECF8E` (trust green), Inter typeface, 4-point grid — across all routes.
- Persist domain state in SQLite via Prisma with a schema that is PostgreSQL-compatible in shape, so that `db:push` against PostgreSQL requires no model changes.
- Provide NextAuth credentials authentication with JWT sessions, role augmentation in the token (`role`, `username`, `isAdmin`), and a custom sign-in page at `/login`.
- Support the complete interaction set: like, comment, save, follow, report, and the seventeen Prisma models enumerated in Section 5.6.
- Exclude all transactional commerce: no cart, no checkout, no payment processing. Product links are external `url` fields on `ProductLink`.

### 2.2 Production Goals (this document)

The production architecture MUST:

- Decompose the monolith into a modular NestJS backend with clearly bounded modules and an evolution path to microservices.
- Serve video at global scale via Bunny CDN backed by Bunny Storage, with sub-segment first-byte delivery.
- Support full-text product, creator, brand, and video search with faceting via Meilisearch.
- Process background work (transcoding fan-out, notification dispatch, search indexing, feed recomputation) asynchronously via Redis + BullMQ.
- Provide horizontal scalability for every stateless component and defined scaling levers for every stateful one.
- Operate with end-to-end observability: metrics (Prometheus), logs (Loki), traces (OpenTelemetry), dashboards (Grafana).
- Deploy via Docker images on Kubernetes with CI/CD through GitHub Actions.
- Maintain the Phase 1 design system and route surface without regression; the user must not perceive the backend migration.

### 2.3 Non-Goals (Phase 1 and immediate production)

The following are explicitly out of scope and SHALL NOT be implemented under this TRD:

- In-app checkout, cart, wallet, escrow, or any payment flow. Product discovery terminates at an external link.
- Native mobile applications (iOS/Android). The platform is a mobile-first responsive web application. A React Native client MAY be introduced in a future TRD.
- Live streaming. Video is uploaded, processed, and served on demand.
- A recommendation model trained on-platform. Feed ranking in production uses a deterministic engagement-weighted heuristic. A learned ranker MAY be introduced later and is scoped in a separate TRD.
- Multi-tenancy / white-label deployments. Shristy is a single-tenant platform.
- Real-time collaborative editing or presence.

### 2.4 Future Scope (signposted, not designed here)

- Affiliate link attribution and click-through analytics.
- Creator monetization, payouts, and tax forms.
- Marketplace-native checkout via a payments provider.
- ML-based personalized feed ranking.
- Push notifications and email digests beyond in-app notifications.

---

## 3. Functional Scope

The functional surface is fixed by the Phase 1 route table and interaction model. The production architecture MUST preserve every capability listed below and MUST NOT remove any.

### 3.1 Route Surface

| Route Group | Path | Auth | Purpose |
|---|---|---|---|
| Public | `/` | Optional | Landing / redirect to feed |
| Auth | `/login` | None | Credentials sign-in |
| Auth | `/onboarding` | Required | Profile creation, role selection (creator/brand), category assignment |
| Main | `/feed` | Required | Vertical snap-scroll video feed with tabs |
| Main | `/discover` | Required | Search and category browse |
| Main | `/upload` | Required (Creator/Brand) | Video upload, metadata, product links |
| Main | `/profile` | Required | Own profile, videos, saved, activity |
| Main | `/activity` | Required | Notifications and engagement history |
| Main | `/creator/[id]` | Optional | Creator public profile and video grid |
| Main | `/brand/[id]` | Optional | Brand public profile and video grid |
| Admin | `/admin/*` | Required (Moderator+) | Moderation queue, CMS, settings, audit log |
| Error | `/_not-found` | None | 404 surface |

### 3.2 Interaction Model

The platform MUST support the following interactions, each backed by the corresponding Prisma model:

- **Like** — toggle a like on a video; `Like` model with `@@unique([userId, videoId])`; denormalized `likeCount` on `Video` and `likeCount` on `User`.
- **Comment** — append a text comment to a video; `Comment` model; denormalized `commentCount` on `Video`.
- **Save** — toggle a save/bookmark; `Save` model with `@@unique([userId, videoId])`; denormalized `saveCount`.
- **Follow** — toggle a follow relationship between users; `Follow` model with `@@unique([followerId, followingId])`; denormalized `followerCount` and `followingCount` on `User`.
- **Report** — submit a moderation report against a video; `Report` model with `status` lifecycle `OPEN → REVIEWING → RESOLVED → DISMISSED`.
- **Share** — increment `shareCount`; no persisted entity in Phase 1, MUST be idempotent per-share-event in production via a short-lived dedup window.
- **Product link** — `ProductLink` attached to a `Video` with `title`, `url`, `price`, `imageUrl`, `isAffiliate`; clicking opens `url` in a new tab. No interception.

### 3.3 Video Lifecycle

A video progresses through the status state machine:

```
PENDING ──(upload complete)──> PROCESSING ──(transcode ok)──> READY ──(moderation pass)──> PUBLISHED
                                   │                              │
                                   ├──(transcode fail)──> FAILED  ├──(moderation reject)──> REJECTED
                                                                   └──(moderation hold)──> HELD
```

Production MUST implement the `PROCESSING`, `HELD`, and explicit `FAILED` states. Phase 1 uses `PENDING` and `PUBLISHED` only. `REJECTED` carries a `rejectionReason`. The system MUST NOT serve a video in any status other than `PUBLISHED` to non-admin users.

---

## 4. Quality Attributes

Each attribute below specifies a measurable target. Targets are normative: a release SHALL be validated against them in pre-production and continuously in production via the observability stack.

### 4.1 Performance

| Metric | Target | Measurement |
|---|---|---|
| Feed first contentful paint (mobile, 4G) | ≤ 1.5 s p95 | RUM, Lighthouse CI |
| Feed video time-to-first-frame | ≤ 800 ms p95 from feed scroll event | Client telemetry |
| API p95 latency (read paths) | ≤ 150 ms | Prometheus histogram |
| API p95 latency (write paths, excl. queue) | ≤ 250 ms | Prometheus histogram |
| Search query p95 | ≤ 120 ms | Meilisearch `/health` + trace |
| Video segment first byte (CDN edge) | ≤ 100 ms p95 | Bunny CDN analytics |
| Background job pickup (queue→start) | ≤ 5 s p95 for P0 jobs | BullMQ metrics |
| DB query p95 (hot paths) | ≤ 30 ms | pg_stat_statements |

The system MUST support 10,000 concurrent feed sessions and 1,000 RPS sustained API throughput on the target cluster size defined in Section 8 without violating the above. Video segments MUST be served from CDN edge cache; the origin SHALL NOT be hit for any segment requested more than once within its TTL.

### 4.2 Availability

- Platform availability target: **99.9%** monthly for the user-facing surface (feed, discover, profile, upload), equating to ≤ 43.2 min/month downtime budget.
- Availability target for the admin surface: **99.5%**.
- The system MUST have no single-point-of-failure in the request path for stateless services. Database and Redis MUST run in primary/replica configurations with automated failover.
- Planned maintenance MUST occur within a published window and MUST NOT exceed the availability budget.
- The system SHALL degrade gracefully: if Meilisearch is unavailable, `/discover` MUST fall back to a Postgres-backed trigram search with reduced ranking quality and a visible "degraded search" indicator.

### 4.3 Security

- All transport MUST use TLS 1.2+; TLS 1.0/1.1 SHALL be disabled at the ingress.
- Passwords MUST be hashed with bcrypt at cost ≥ 12 (Phase 1 uses bcryptjs; production MAY migrate to argon2id with a rehash-on-login migration).
- JWT access tokens MUST have a lifetime ≤ 15 minutes; refresh tokens MUST rotate on use and MUST be revoked on logout. The refresh token store MUST reside in Redis with a TTL matching the refresh lifetime.
- Every mutation endpoint MUST validate input with Zod schemas; no request body SHALL reach a service function unvalidated.
- Rate limiting MUST be enforced at the ingress per-IP and per-user: 100 req/min anonymous, 600 req/min authenticated, 30 mutations/min on write paths. Abuse responses MUST return HTTP 429 with `Retry-After`.
- All `ProductLink.url` values MUST be validated against an allowlist of URL schemes (`https` only) and MUST pass through a confirmation interstitial if the domain is not on a maintained allowlist.
- The admin surface MUST require role ≥ `MODERATOR` and SHALL enforce row-level visibility: moderators see only `Report` and `Video` rows in their assigned categories; admins see all.
- PII access (email, IP, location) MUST be logged to `AuditLog` with `userId`, `action`, `entity`, `entityId`, and `metadata`.

### 4.4 Reliability

- The system MUST tolerate the loss of any single worker pod, any single Redis replica, and any single DB replica without user-visible failure.
- Background jobs MUST be idempotent and MUST be retried with exponential backoff (base 1 s, factor 2, max 60 s, max attempts 5). Poisoned jobs MUST be moved to a dead-letter queue and surfaced on a Grafana panel.
- Video upload MUST use resumable, chunked uploads; a failed chunk MUST be retriable without re-uploading the whole file.
- The system MUST perform automated daily backups of PostgreSQL with a 30-day retention and a tested restore drill quarterly. RPO ≤ 24 h, RTO ≤ 4 h.

### 4.5 Maintainability

- The codebase MUST pass `tsc --noEmit` and `next lint` (or the backend equivalent) with zero errors on every commit.
- Test coverage for service-layer logic MUST be ≥ 80% line coverage; coverage SHALL NOT be gamed with no-op tests.
- Every public API endpoint MUST have an OpenAPI 3.1 schema; the schema MUST be generated from code (NestJS `@nestjs/swagger` decorators), not hand-authored.
- The repository MUST be a monorepo (Section 11) with deterministic installs (lockfile committed) and reproducible builds.
- A change to any `packages/*` MUST propagate to consuming `apps/*` via the monorepo's build graph, not via published packages.

### 4.6 Scalability

- Every stateless service MUST be horizontally scalable behind a load balancer with no session affinity.
- The database MUST use connection pooling (PgBouncer, transaction mode) with a pool sized to keep DB connections ≤ 60% of `max_connections`.
- The feed MUST be cacheable: a feed page for a given user cohort SHALL be served from Redis with a TTL of 60 s and SHALL be invalidated on publish of a new video to that cohort.
- Video transcoding jobs MUST be partitioned by priority and MAY be routed to a dedicated worker pool with GPU access for the encode step.

### 4.7 Accessibility

- All user-facing surfaces MUST conform to **WCAG 2.2 AA**.
- Interactive controls MUST have a visible focus indicator with contrast ratio ≥ 3:1.
- Video MUST expose captions; uploads SHOULD accept a caption track and the platform MUST display a "captions unavailable" badge when absent.
- Color is never the sole carrier of state; every status badge MUST include an icon or text label.
- The snap-scroll feed MUST support keyboard navigation (ArrowUp/ArrowDown) and MUST respect `prefers-reduced-motion` by replacing snap animation with instant scroll.

### 4.8 Observability

- Every service MUST emit structured JSON logs with correlation ID, user ID (if authenticated), request ID, and trace ID.
- Every service MUST expose a `/metrics` endpoint in Prometheus exposition format covering: HTTP request count, latency histogram, error count, queue depth, DB pool utilization, cache hit ratio.
- Distributed tracing MUST be enabled end-to-end (ingress → API → queue → worker → DB) via OpenTelemetry.
- Three golden-signal dashboards MUST exist per service: traffic, errors, latency, saturation. A fourth dashboard for video pipeline health (upload rate, transcode queue depth, transcode duration, failure rate) MUST exist.
- Alerts MUST be defined for: SLO burn rate > 2× budget, error rate > 1% over 5 min, queue depth > 1,000 for > 5 min, DB primary CPU > 80% for > 10 min, CDN origin hit rate > 5%.

---

## 5. System Architecture

### 5.1 Topology Overview

The production system is a modular-monolith backend (NestJS) fronted by a Next.js application, backed by PostgreSQL, Redis, Meilisearch, and Bunny Storage/CDN, orchestrated on Kubernetes, with async work via BullMQ. The diagram below is the authoritative reference for component placement and data paths.

```
                            ┌──────────────────────────────────────────┐
                            │                 CLIENTS                    │
                            │  Mobile Web (PWA)   Desktop Web   Admin   │
                            └───────────────┬──────────────────────────┘
                                            │ HTTPS (TLS 1.2+)
                                            ▼
                           ┌────────────────────────────────────────┐
                           │           INGRESS (NGINX Ingress)       │
                           │  TLS termination · rate limit · WAF     │
                           │  routing: /api/* → backend, /* → web    │
                           └──────┬───────────────────────┬──────────┘
                                  │                       │
                       /api/*     ▼                       ▼  /*
                  ┌──────────────────────┐      ┌─────────────────────┐
                  │  NEXT.JS BFF (web)   │      │  NEXT.JS BFF (web)  │
                  │  SSR/RSC · route     │      │  static + ISR       │
                  │  handlers · auth     │      │  pages              │
                  └─────────┬────────────┘      └─────────────────────┘
                            │ REST (internal, mTLS)
                            ▼
            ┌───────────────────────────────────────────────────┐
            │              NESTJS BACKEND (modular monolith)      │
            │                                                   │
            │  ┌────────┐ ┌────────┐ ┌────────┐ ┌────────────┐  │
            │  │  Auth  │ │ Video  │ │ Feed   │ │  Search    │  │
            │  │ Module │ │ Module │ │ Module │ │  Module    │  │
            │  └────────┘ └────┬───┘ └───┬────┘ └─────┬──────┘  │
            │  ┌────────┐ ┌────┴───┐ ┌───┴────┐ ┌─────┴──────┐  │
            │  │ User   │ │Interact│ │Moder-  │ │ Notification│ │
            │  │ Module │ │ Module │ │ation   │ │  Module     │  │
            │  └────────┘ └────────┘ └────────┘ └─────┬──────┘  │
            └────────────────┬──────────────────────────┼────────┘
                             │                          │ enqueue
                             │                          ▼
                             │            ┌──────────────────────┐
                             │            │  REDIS + BULLMQ       │
                             │            │  (queue + pub/sub)    │
                             │            └──────────┬───────────┘
                             │                       │ dequeue
                             │                       ▼
                             │            ┌──────────────────────┐
                             │            │  WORKER POOL          │
                             │            │  transcode · index    │
                             │            │  notify · recompute   │
                             │            └──────────┬───────────┘
                             ▼                       ▼
        ┌──────────────────────────┐    ┌──────────────────────────┐
        │   POSTGRESQL 16          │    │   MEILISEARCH            │
        │   primary + 2 replicas   │    │   (search index)         │
        │   PgBouncer pool         │    │                          │
        └──────────────────────────┘    └──────────────────────────┘

        ┌──────────────────────────┐    ┌──────────────────────────┐
        │   BUNNY STORAGE          │    │   BUNNY CDN              │
        │   (video/image origin)   │───>│   (global edge delivery) │
        └──────────────────────────┘    └──────────────────────────┘

        ┌──────────────────────────────────────────────────────────┐
        │   OBSERVABILITY                                           │
        │   Prometheus → Grafana · Loki · OpenTelemetry Collector  │
        └──────────────────────────────────────────────────────────┘
```

### 5.2 Next.js Application (BFF + UI)

The Next.js application retains its Phase 1 role as the user-facing surface and acts as a Backend-for-Frontend. Responsibilities:

- Render all routes listed in Section 3.1 via the App Router, using React Server Components by default and `"use client"` only where interactivity requires it.
- Hold the "Slate & Signal" design system (tokens in `src/design-system/`): `bg #0B0C0E`, `surface #141518`, `surface2 #1C1E22`, `accent #3ECF8E`, Inter font, 4-point spacing grid.
- Operate NextAuth (or Auth.js / Better Auth in production) for session management client-side; the JWT is forwarded to the backend on internal API calls.
- Implement Route Handlers (`/api/*`) that proxy to the NestJS backend, applying response caching where safe (feed pages, category lists) and no-store for personalized mutations.
- Own ISR/SSR for semi-static surfaces (CMS pages, creator/brand profiles) with revalidation hooks triggered by backend events via webhook.

The BFF MUST NOT contain business logic. It MUST NOT write directly to PostgreSQL. All mutations flow through the backend.

### 5.3 NestJS Backend (Modular Monolith)

The backend is a single NestJS process composed of modules with hard boundaries. Each module owns its Prisma models and exposes a typed service interface; cross-module access goes through the interface, never through direct Prisma access to another module's tables. This discipline is what makes the later extraction to microservices mechanical rather than surgical.

Modules and their owned models:

| Module | Owns | Exposes |
|---|---|---|
| Auth | `User`, `Account`, `Session`, `VerificationToken` | login, register, refresh, revoke, session resolve |
| User | `User` (profile fields), `CreatorProfile`, `BrandProfile` | profile CRUD, role upgrade, follow graph reads |
| Catalog | `Category` | category tree, slug resolution |
| Video | `Video`, `ProductLink` | upload initiate, metadata update, status transitions, video fetch |
| Feed | (read model over `Video`, `Follow`) | personalized feed page, trending feed |
| Interaction | `Like`, `Save`, `Comment`, `Follow` | toggle like/save/follow, add comment, counts |
| Moderation | `Report`, `Video.status` mutations | report intake, queue, resolution, audit |
| Notification | `Notification` | create, list, mark-read, dispatch fan-out |
| Admin | `CmsPage`, `AppSetting`, `AuditLog` | CMS CRUD, settings, audit query |
| Search | (projection to Meilisearch) | index, query, facet |
| Storage | (Bunny integration) | presign upload, sign CDN URL |

The modular-monolith form is chosen over an immediate microservices split because: (a) the domain is small enough that a single bounded context fits; (b) cross-module transactions (e.g., "like a video" touches `Like`, `Video.likeCount`, `Notification`, `User.likeCount`) are simpler within a process; (c) operational overhead of a service mesh is not justified at the expected Phase 2 scale. The split becomes warranted when a single module's scale or release cadence diverges from the rest; the candidate first extraction is the Video/Transcode pipeline (Section 6).

### 5.4 PostgreSQL 16

Primary datastore. The Prisma schema in Phase 1 (`prisma/schema.prisma`) is structurally PostgreSQL-ready: the only change required at migration is the `datasource` block (`provider = "postgresql"`) and addition of Postgres-specific features (enums, arrays for social links, JSONB for `AuditLog.metadata`). The schema's denormalized counters (`likeCount`, `viewCount`, `followerCount`, etc.) MUST be maintained inside transactions that also write the fact row, and SHOULD be recalculated by a reconciliation job nightly to detect drift.

Deployment: one primary, two synchronous replicas. Reads from replicas for feed/search projection and admin analytics; writes and transactional reads (e.g., `@@unique` checks for like/save/follow) MUST hit the primary. PgBouncer in transaction mode fronts all connections.

### 5.5 Redis + BullMQ

Two logical Redis instances (may be one physical in dev, MUST be separate in prod):

1. **Queue Redis** — backs BullMQ queues: `transcode`, `search-index`, `notification`, `feed-recompute`, `report-notify`. Each queue has concurrency limits and per-priority lanes.
2. **Cache/Session Redis** — feed page cache, refresh-token store (with TTL), rate-limit counters, and BullMQ pub/sub channels for real-time notification fan-out.

Redis MUST be configured with AOF persistence for the session/cache instance (token revocation must survive restart) and MAY run without persistence for the queue instance (jobs are recoverable from the DB source-of-truth).

### 5.6 Meilisearch

Indexes: `videos`, `creators`, `brands`, `products`. The Search module owns the projection from PostgreSQL to Meilisearch; writes to authoritative tables enqueue a `search-index` job that performs a delta upsert. Meilisearch is the only query engine for `/discover`; the DB is not queried for search. Facets: category, contentType, price-bucket, creator. The system MUST rebuild an index from scratch within 30 minutes from a snapshot of PostgreSQL.

### 5.7 Bunny Storage + Bunny CDN

Bunny Storage is the origin for all binary assets: source video, transcoded renditions, thumbnails, avatars, brand logos. Bunny CDN sits in front with pull-zone configuration: video segments cached at edge with a 24 h TTL, images cached 7 days, immutable assets (`/static/*`) cached 1 year with content-hash filenames.

The Storage module issues short-lived signed upload URLs to the client; the client uploads directly to Bunny Storage (bypassing the backend for the byte path), then notifies the backend of completion via a callback that enqueues transcoding. This pattern — direct-to-storage upload with backend metadata orchestration — is mandatory; the backend MUST never proxy video bytes.

### 5.8 Worker Pool

A separate deployment of the same NestJS codebase (or a slim worker build) that consumes BullMQ queues. Workers are stateless and horizontally scalable. The transcode worker is special-cased: it MAY require GPU nodes and is therefore a separately scaled Deployment with node affinity. Transcoding produces HLS renditions at multiple bitrates (240p, 480p, 720p, 1080p) with a default ABR ladder; segments are written back to Bunny Storage and the manifest URL is recorded on `Video`.

### 5.9 Observability Stack

- **Prometheus** scrapes `/metrics` from every service and worker pod.
- **Grafana** renders dashboards and fires alerts to Alertmanager → on-call.
- **Loki** ingests structured logs via Promtail sidecars; logs are queryable by trace ID and user ID.
- **OpenTelemetry Collector** receives traces from all instrumented services and exports to a trace backend (Tempo or Jaeger).

---

## 6. Service Decomposition

### 6.1 Boundary Principles

Module boundaries are drawn along the following rules:

1. **Ownership is exclusive.** A Prisma model is owned by exactly one module. Other modules read it via the owning module's service interface or via a denormalized read model — never by direct Prisma query.
2. **Facts and projections are separated.** `Like`, `Save`, `Comment`, `Follow` are facts (owned by Interaction). `Video.likeCount` and `User.followerCount` are projections (owned by Video and User respectively) maintained transactionally and reconciled periodically.
3. **Read paths may be served from projections; write paths always write facts.** The Feed module reads projections; it never writes them.
4. **External integrations are isolated.** Storage (Bunny) and Search (Meilisearch) are their own modules so that swapping either is localized.

### 6.2 Module Responsibilities

**Auth Module.** Owns credential verification, token issuance, refresh rotation, revocation. Stores refresh tokens in Redis. MUST NOT own profile data beyond what auth requires (email, password hash, role). Profile fields (`bio`, `image`, `username`) belong to User module.

**User Module.** Owns profile reads/writes, role upgrade flows (User → Creator or Brand via onboarding), and the read-side of the follow graph. The write-side of the follow graph belongs to Interaction to keep all toggle logic in one place.

**Video Module.** Owns the video lifecycle (Section 3.3), product links, and the `videoUrl`/`thumbnailUrl` fields. Coordinates with Storage for upload URLs and with the transcode worker via queue. Owns the `Video` projection counters (`viewCount`, `likeCount`, etc.) and is responsible for their transactional update on interaction events received from Interaction.

**Feed Module.** Stateless read module. Computes a feed page from `Video` (published, by cohort) and `Follow` (for the "following" tab). Caches pages in Redis keyed by `cohort:cursor`. Does not own any table.

**Interaction Module.** Owns `Like`, `Save`, `Comment`, `Follow` facts. On each successful write, publishes an internal event (`video.liked`, `user.followed`, etc.) that other modules consume to update projections or enqueue notifications. Events are delivered in-process via NestJS event emitters in the monolith; when extracted to microservices they become Kafka/NATS topics.

**Moderation Module.** Owns `Report` and the mutations of `Video.status` that result from moderation actions. Every status transition is audited to `AuditLog`.

**Notification Module.** Owns `Notification` rows and the fan-out dispatch. Subscribes to interaction events; creates notification rows and enqueues a `notification` job per recipient channel.

**Admin Module.** Owns `CmsPage`, `AppSetting`, `AuditLog`. Enforces role-based visibility. AuditLog is append-only; no row is ever deleted or updated.

**Search Module.** Owns the Meilisearch projection. Subscribes to video/creator/brand/product change events and enqueues `search-index` jobs.

**Storage Module.** Owns no table; wraps the Bunny SDK. Issues signed upload URLs, signs CDN playback URLs with token-based access for premium/restricted content (future), and exposes a `deleteAsset` operation used by Moderation on takedown.

### 6.3 Why These Boundaries

The boundaries cluster around **write-ownership of a fact family**. Interaction owns the four toggle-facts because they share an idempotency pattern (`@@unique` + upsert) and a common event-emission contract. Video owns the lifecycle state machine and its projections because the projection invariants are coupled to the lifecycle (a `REJECTED` video's counters are frozen). Moderation is separated from Video because its consumers (admin UI, audit) and its trust level (elevated role) differ, and because extracting it later as a separate service for compliance isolation is plausible. Search and Storage are integration adapters; isolating them is standard hygiene.

The boundaries are **not** drawn along UI routes. `/feed` is rendered by the BFF but its data is assembled across Feed, Video, User, and Interaction modules — correctly, because the route is a composition boundary, not a domain boundary.

---

## 7. Data Flow

### 7.1 Video Feed Load

```
Client scrolls → GET /api/feed?cursor=...&tab=following
  → BFF validates session, extracts userId + cohort
  → BFF calls backend GET /feed?userId&cursor&tab
    → Feed module checks Redis cache key `feed:{cohort}:{cursor}:{tab}`
      HIT  → return cached payload (TTL 60s)
      MISS → Feed module queries Video (published, orderBy createdAt)
             + Follow (for following tab) + Interaction projection (liked/saved flags)
             → assemble page (10 items)
             → write to Redis (TTL 60s, skip on following tab for personalization)
    → return JSON
  → BFF forwards to client with Cache-Control: private, max-age=30
Client renders cards; <video> prefetches next segment via CDN
```

Cache invalidation: any new `Video` published to a cohort enqueues a `feed-recompute` job that purges `feed:{cohort}:*` keys. The following-tab feed is not cached cohort-wide; it is cached per-user with a 30 s TTL.

### 7.2 Video Upload

```
Client → POST /api/video/upload/initiate  { filename, size, contentType, categoryId, title }
  → BFF → backend Video.uploadInitiate
    → Video module validates (Zod), creates Video row status=PENDING
    → Storage module issues signed multipart upload URL set (Bunny)
    → returns { videoId, uploadUrls[] }
Client uploads chunks directly to Bunny Storage (parallel, resumable)
Client → POST /api/video/upload/complete { videoId }
  → Video.uploadComplete
    → marks status=PROCESSING
    → enqueues transcode job { videoId, sourceKey }
Worker (transcode) dequeues:
  → pulls source from Bunny Storage
  → produces HLS renditions (240/480/720/1080)
  → writes renditions to Bunny Storage
  → updates Video: videoUrl=manifest, thumbnailUrl, duration, status=READY
  → enqueues moderation check (automated: duration, resolution, hash dedup)
  → on auto-pass: status=PUBLISHED; enqueues search-index + feed-recompute
  → on auto-hold: status=HELD; enqueues moderation queue notification
```

### 7.3 Search Query

```
Client → GET /api/discover?q=...&facets=category,contentType&page=0
  → BFF → backend Search.query
    → Search module queries Meilisearch index `videos`
    → returns hits + facet counts
  → BFF returns JSON, Cache-Control: public, max-age=10, s-maxage=30
Fallback (Meilisearch down):
  → Search module catches error, queries Postgres via trigram (pg_trgm) on Video.title
  → returns reduced results with `degraded: true` flag
  → emits alert
```

### 7.4 Like / Comment / Save

```
Client → POST /api/interactions/like { videoId }
  → BFF → backend Interaction.toggleLike
    → transaction:
        upsert Like (@@unique [userId,videoId]) — delete if exists, create if not
        update Video.likeCount ± 1
        update User.likeCount ± 1
    → emit `video.liked` / `video.unliked` event (in-process)
    → return { liked, likeCount }
  Listeners:
    → Notification: if liked (not unliked) and liker != creator, enqueue notification job
    → Feed: invalidate affected feed caches (best-effort, debounced)
```

Comment and Save follow the same pattern with their respective facts and projections. The transaction MUST use `SERIALIZABLE` isolation on the `Like`/`Save`/`Follow` upsert to defeat the race between two concurrent toggles; the `@@unique` constraint is the backstop.

### 7.5 Follow

```
Client → POST /api/interactions/follow { targetUserId }
  → Interaction.toggleFollow
    → transaction:
        upsert Follow (@@unique [followerId,followingId])
        update User.followerCount (target) ± 1
        update User.followingCount (follower) ± 1
    → emit `user.followed` / `user.unfollowed`
  Listeners:
    → Notification: enqueue follow notification to target
    → Feed: purge follower's following-tab cache
```

### 7.6 Report

```
Client → POST /api/reports { videoId, reason, description }
  → Moderation.createReport
    → creates Report status=OPEN
    → enqueues `report-notify` job
    → if reporter is admin/mod: optionally transition Video to HELD
Worker (report-notify):
  → fetches assigned moderators for video's category
  → creates Notification rows for each
Moderator (admin UI) → POST /admin/reports/{id}/resolve { decision }
  → Moderation.resolve
    → transaction: Report.status=RESOLVED|DISMISSED, Video.status mutated per decision
    → AuditLog append
    → Notification to reporter
    → if takedown: Storage.deleteAsset for renditions + Search.deindex
```

---

## 8. Infrastructure Topology

### 8.1 Kubernetes Cluster Layout

A single regional cluster (multi-AZ) in Phase 2, expanding to multi-region active-passive in Phase 3. Node pools:

| Node Pool | Taint/Affinity | Workloads | Sizing |
|---|---|---|---|
| `app` | none | next-web, backend, worker (general) | 4 vCPU / 8 GiB, autoscale 3–20 |
| `data` | dedicated | (managed Postgres/Redis outside cluster) | n/a — managed service |
| `gpu` | `nvidia.com/gpu` | transcode worker | 4 vCPU + 1 GPU, autoscale 1–5 |
| `infra` | none | prometheus, loki, otel-collector, ingress | 8 vCPU / 16 GiB, static 3 |

Managed PostgreSQL and Redis are used in production (RDS/Cloud SQL equivalents); self-hosting stateful data services on-cluster is a non-goal.

### 8.2 Ingress

NGINX Ingress Controller with cert-manager for TLS. Routing rules:

- `/*` → `next-web` service (port 3000)
- `/api/*` → `next-web` service (Route Handlers proxy to backend)
- `/admin/api/*` → `backend` service (port 4000), IP-allowlisted to corporate egress + VPN
- `/healthz`, `/metrics` → respective service ports, scraped only by Prometheus

Rate limiting is enforced at the ingress via `limit_req` with the limits in Section 4.3, keyed by `$remote_addr` for anonymous and `$jwt_sub` for authenticated (extracted via an auth-request subrequest).

### 8.3 Service Mesh

A service mesh (Linkerd or Istio) is **deferred**. Internal service-to-service traffic in the modular monolith is in-process; the only cross-pod traffic is backend↔worker via Redis (not HTTP) and backend↔Bunny/Meilisearch (egress). mTLS to external dependencies is terminated at the egress via standard TLS. A mesh SHALL be reconsidered when the first microservice extraction occurs.

### 8.4 Pod Sizing Estimates (steady state, 10k concurrent users)

| Deployment | Replicas | CPU req | Mem req | CPU limit | Mem limit |
|---|---|---|---|---|---|
| next-web | 6 | 500m | 512Mi | 2000m | 2Gi |
| backend | 8 | 1000m | 1Gi | 3000m | 4Gi |
| worker-general | 4 | 500m | 512Mi | 2000m | 2Gi |
| worker-transcode | 2 (GPU) | 1000m | 2Gi | 4000m | 8Gi |
| ingress | 3 | 500m | 512Mi | 2000m | 1Gi |
| otel-collector | 3 | 500m | 512Mi | 1000m | 1Gi |

HPA scales on CPU > 70% and on a custom metric (RPS per pod). Database connection pool budget: backend pods × PgBouncer pool (20) ≤ 200 connections, well under a `max_connections=300` Postgres default.

---

## 9. Communication Patterns

### 9.1 Synchronous (Client → Backend)

All client-initiated requests are synchronous REST/JSON over HTTPS. The BFF proxies to the backend over the cluster network. Request/response contracts are defined by Zod schemas in `packages/types` and exposed as OpenAPI 3.1 by the backend. Idempotency: mutation endpoints accept an `Idempotency-Key` header; the backend deduplicates against a Redis set with a 24 h TTL.

### 9.2 Asynchronous (Background Jobs)

BullMQ queues with the following semantics:

| Queue | Concurrency | Priority lanes | Max attempts | Backoff |
|---|---|---|---|---|
| `transcode` | 1 per GPU pod | high (creator), normal | 5 | exp 1s×2 |
| `search-index` | 10 | single | 8 | exp 2s×2 |
| `notification` | 20 | single | 5 | exp 1s×2 |
| `feed-recompute` | 5 | single | 3 | fixed 5s |
| `report-notify` | 5 | single | 5 | exp 1s×2 |

Every job payload MUST be self-contained (no references to in-memory state) and MUST be idempotent: re-execution produces the same end state. Jobs that exhaust retries move to a dead-letter queue and emit an alert.

### 9.3 Pub/Sub (Notifications and Internal Events)

Within the monolith, NestJS `EventEmitter2` delivers domain events synchronously-in-process to listeners. For fan-out to clients (real-time notification badge), a Redis Pub/Sub channel `notify:{userId}` is used; the BFF holds a WebSocket/SSE subscription per connected client and forwards payloads. This channel is best-effort; the `Notification` table is the source of truth and is polled on reconnect.

When a module is extracted to a microservice, its in-process event subscriptions are replaced by Kafka/NATS consumers with the same event schema; the schema lives in `packages/types` and is versioned with a backward-compatible strategy (additive fields only; removals require a deprecation cycle).

---

## 10. Scaling Strategy

### 10.1 Stateless Services

`next-web`, `backend`, and `worker-general` are stateless and scale horizontally behind HPA. No session affinity; the JWT is the only per-request identity and is self-contained. The BFF's NextAuth session cookie is verified statelessly via the JWT signature; no server-side session lookup is required for the common path.

### 10.2 Video Delivery

Video is the dominant bandwidth consumer and is served entirely from Bunny CDN edge. The origin (Bunny Storage) is hit at most once per segment per edge POP; thereafter the edge serves cached bytes. The system MUST set cache headers so that the CDN origin-shield ratio is ≥ 100:1 at scale. Uploads flow direct-to-storage, so the backend and BFF are never in the byte path.

### 10.3 Database

- **Vertical:** start at 8 vCPU / 32 GiB; scale up before out.
- **Read replicas:** two replicas; BFF/backend read paths route to replicas via PgBouncer's query-level routing or a read-only DSN for explicitly read-only operations.
- **Writes:** remain on primary. The highest-write tables are `Like`, `Comment`, `Notification`; their `@@unique` constraints and append-only nature make them candidates for partitioning by `createdAt` month once any single table exceeds 50M rows.
- **Connection pooling:** PgBouncer transaction mode, pool 20 per backend pod, max client connections bounded to keep DB connections ≤ 60% of `max_connections`.

### 10.4 Queue Scaling

Worker HPA scales on queue depth: `transcode` queue depth > 5 for > 2 min triggers GPU pod scale-up; `notification` depth > 200 triggers general-worker scale-up. Scale-down is conservative (5 min stabilization) to avoid thrash on bursty traffic.

### 10.5 Cache Strategy

- Feed pages: Redis, TTL 60 s, cohort-keyed for `for-you`, user-keyed for `following`.
- Category lists: Redis, TTL 5 min.
- Creator/Brand profile: Redis, TTL 60 s, invalidated on profile update.
- Search results: Meilisearch's own cache + BFF `s-maxage=30`.
- Session/refresh tokens: Redis, TTL = token lifetime, not cached beyond.

Cache stampede protection: all cache fills use a Redis `SETNX` lock with 5 s TTL so only one worker recomputes a key; concurrent readers wait 200 ms then re-check, falling back to a stale value if present.

---

## 11. Repository Structure

A single monorepo managed with pnpm workspaces and Turborepo for the build graph. The Phase 1 codebase (`src/`) is reorganized into `apps/web` preserving the existing feature-first layout (`features/`, `services/`, `design-system/`, `components/`, `hooks/`, `store/`, `utils/`, `types/`, `constants/`, `providers/`).

```
shristy/
├── apps/
│   ├── web/                     # Next.js BFF + UI (migrated from current src/)
│   │   ├── src/
│   │   │   ├── app/             # App Router routes (Phase 1 route table)
│   │   │   ├── features/        # feature-first slices (feed, upload, profile...)
│   │   │   ├── services/        # BFF API client wrappers
│   │   │   ├── design-system/   # Slate & Signal tokens
│   │   │   ├── components/      # shared UI (Button, Sheet, Toast, Avatar, Badge)
│   │   │   ├── hooks/           # useFollow, useShare, ...
│   │   │   ├── store/           # client state
│   │   │   ├── providers/       # NextAuth provider, query provider
│   │   │   ├── lib/             # auth, prisma (BFF-local), api, session
│   │   │   ├── constants/
│   │   │   └── types/
│   │   ├── public/
│   │   ├── next.config.js
│   │   ├── tailwind.config.ts
│   │   └── tsconfig.json
│   ├── admin/                   # Next.js admin panel (or section of web)
│   └── backend/                 # NestJS modular monolith
│       ├── src/
│       │   ├── modules/
│       │   │   ├── auth/
│       │   │   ├── user/
│       │   │   ├── catalog/
│       │   │   ├── video/
│       │   │   ├── feed/
│       │   │   ├── interaction/
│       │   │   ├── moderation/
│       │   │   ├── notification/
│       │   │   ├── admin/
│       │   │   ├── search/
│       │   │   └── storage/
│       │   ├── queue/           # BullMQ producers + consumers
│       │   ├── events/          # domain event definitions
│       │   ├── prisma/          # schema + migrations + seed
│       │   ├── common/          # guards, interceptors, filters, pipes
│       │   └── main.ts
│       └── test/
├── packages/
│   ├── ui/                      # shared React components (Button, etc.) — used by web + admin
│   ├── config/                  # eslint, tsconfig, tailwind presets
│   ├── types/                   # Zod schemas + TS types shared web↔backend (OpenAPI source)
│   ├── hooks/                   # framework-agnostic React hooks
│   ├── utils/                   # pure functions (formatters, validators)
│   └── shared/                  # domain constants, enums (VideoStatus, ReportReason)
├── docs/
│   ├── trd/                     # this document + sibling TRDs
│   ├── srs/
│   └── adr/                     # architecture decision records
├── deployment/
│   ├── docker/
│   │   ├── web.Dockerfile
│   │   ├── backend.Dockerfile
│   │   └── worker.Dockerfile
│   ├── k8s/
│   │   ├── base/
│   │   └── overlays/{dev,staging,prod}
│   └── helm/
├── .github/
│   └── workflows/               # CI: lint, typecheck, test, build, deploy
├── turbo.json
├── pnpm-workspace.yaml
├── package.json
└── AGENTS.md
```

Conventions:

- `packages/types` is the single source for API contracts. The backend generates OpenAPI from it; the web app imports the TS types. No hand-duplicated types cross the boundary.
- `packages/shared` holds domain enums (`VideoStatus`, `ReportReason`, `NotificationType`) as plain TS `const` objects + union types, importable by both frontend and backend without framework coupling.
- The `apps/web/src/features/` layout from Phase 1 is preserved; each feature folder MAY contain `components/`, `hooks/`, and a `data.ts`/`api.ts` client that calls the BFF Route Handler, which proxies to the backend.
- Turborepo task graph: `build` depends on upstream `^build`; `lint`, `typecheck`, `test` run in parallel per package.

---

## 12. User Roles

### 12.1 Role Definitions

The `User.role` field (Phase 1 default `"USER"`) is augmented by `User.isAdmin` and by profile presence (`CreatorProfile`, `BrandProfile`). Production normalizes this into a single role enum with the following hierarchy:

| Role | Value | Granted By | Revocable |
|---|---|---|---|
| Guest | — (unauthenticated) | default | n/a |
| User | `USER` | registration | self-delete |
| Creator | `CREATOR` | onboarding + `CreatorProfile` creation | admin or self |
| Brand | `BRAND` | onboarding + `BrandProfile` creation | admin or self |
| Moderator | `MODERATOR` | admin assignment | admin |
| Admin | `ADMIN` | super-admin assignment | super-admin |
| Super Admin | `SUPER_ADMIN` | bootstrap / existing super-admin | requires 2 super-admin approvals |

### 12.2 Capabilities Matrix

| Capability | Guest | User | Creator | Brand | Moderator | Admin | Super Admin |
|---|---|---|---|---|---|---|---|
| View published feed | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| Search / discover | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| Like / comment / save | — | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| Follow | — | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| Upload video | — | — | ✓ | ✓ | ✓ | ✓ | ✓ |
| Edit own profile | — | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| Report content | — | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| View moderation queue | — | — | — | — | ✓ (assigned cats) | ✓ | ✓ |
| Transition video status (moderation) | — | — | — | — | ✓ (assigned cats) | ✓ | ✓ |
| Manage CMS pages | — | — | — | — | — | ✓ | ✓ |
| Manage app settings | — | — | — | — | — | ✓ | ✓ |
| Assign moderator role | — | — | — | — | — | — | ✓ |
| Assign admin role | — | — | — | — | — | — | ✓ |
| View audit log | — | — | — | — | — | ✓ | ✓ |
| Delete user | — | — | — | — | — | — | ✓ |

A Creator who is also a Brand is not permitted; onboarding forces a single profile type. A Moderator with no category assignments sees an empty queue; the admin UI MUST surface this state explicitly.

---

## 13. Technology Decisions & Rationale

| Decision | Chosen | Alternatives Considered | Rationale |
|---|---|---|---|
| Frontend framework | Next.js 14 (App Router) | Remix, SvelteKit, CRA | Phase 1 already on Next.js; RSC + Route Handlers fit the BFF role; App Router is the supported path. Switching cost outweighs marginal gains. |
| Language | TypeScript | JavaScript, ReasonML | Existing codebase; type safety across web↔backend via shared `packages/types`. |
| Styling | Tailwind CSS 3.4 | CSS Modules, styled-components, vanilla-extract | Existing; utility-first suits a dark-first design system with few components; zero runtime cost. |
| Backend framework | NestJS | Express + tsoa, Fastify, Foal, pure Express | Module + DI model enforces the boundaries in Section 6; first-class OpenAPI; mature ecosystem; familiar to TS engineers. |
| DB | PostgreSQL 16 | MySQL, CockroachDB, MongoDB | Prisma schema already Postgres-shaped; JSONB for `AuditLog.metadata`; mature replication; pg_trgm for search fallback. |
| ORM | Prisma 5.22 | TypeORM, Drizzle, Kysely | Existing; migration story from SQLite to Postgres is a one-line provider change; `@@unique` and `@id @default(cuid())` map cleanly. |
| Auth | Auth.js / Better Auth | NextAuth v4 (current), Lucia, custom | NextAuth v4 works for Phase 1 but is superseded; Better Auth offers refresh rotation and session revocation out of the box. Migration is incremental. |
| Video storage | Bunny Storage | S3, R2, Backblaze B2 | Cost-effective egress; integrated CDN; single-vendor storage+CDN reduces operational surface. |
| Video CDN | Bunny CDN | Cloudflare, CloudFront, Fastly | Pair with Bunny Storage for origin-shield efficiency; per-request pricing suits a video-heavy but bursty workload. |
| Search | Meilisearch | Algolia, Typesense, ElasticSearch | Self-hostable (data residency); sub-100ms typical; faceting; trivial Postgres sync. Algolia rejected on cost + SaaS dependency; ES rejected on operational weight. |
| Queue | Redis + BullMQ | RabbitMQ, SQS, Kafka | Redis already required for cache/session; BullMQ gives typed jobs, retries, DLQ, priorities. Kafka overkill at this scale. |
| Cache | Redis | Memcached, in-process | Required anyway for sessions; persistence for token revocation; pub/sub for notifications. |
| Container | Docker | Podman, containerd direct | De facto K8s runtime; broad registry support. |
| Orchestration | Kubernetes | ECS, Nomad, serverless (Cloud Run) | Multi-cloud portability; HPA on custom metrics; matches the skill profile. ECS rejected on cloud lock-in; serverless rejected on cold-start sensitivity for video upload callbacks. |
| CI/CD | GitHub Actions | GitLab CI, CircleCI, Jenkins | Repo is on GitHub; generous Linux runner minutes; matrix builds for the monorepo. |
| Monitoring | Prometheus + Grafana | Datadog, New Relic, CloudWatch | Self-hostable; no per-host pricing; PromQL is portable; matches Loki stack. |
| Logs | Loki | ELK, Datadog Logs | Integrates with Grafana; label-based indexing suits the trace-ID correlation model; lower resource cost than ES for logs. |
| Tracing | OpenTelemetry → Tempo | Jaeger, Datadog APM | Vendor-neutral instrumentation standard; Tempo integrates with Grafana. |
| Monorepo tooling | pnpm + Turborepo | Nx, Lerna, bazel | pnpm is the existing package manager; Turborepo gives the task graph with minimal config; Nx is heavier than needed. |
| Font | Inter | system fonts, Geist | Phase 1 choice; high legibility at small sizes for mobile feed UI; variable font for weight range. |

---

## 14. Constraints & Trade-offs

1. **SQLite in Phase 1 vs PostgreSQL in production.** The Prisma schema is portable, but SQLite lacks `SERIALIZABLE` correctness in the concurrent-toggle case and lacks `pg_trgm`. Phase 1 accepts potential toggle races in exchange for zero-ops dev database. Production MUST run on PostgreSQL before any load test.

2. **Modular monolith vs microservices.** Chosen monolith-first. Trade-off: faster initial delivery and simpler transactions, at the cost of a future extraction effort. Mitigation: the module boundaries in Section 6 are drawn so extraction is mechanical. The first candidate for extraction is the transcode pipeline, which has different scaling and runtime (GPU) characteristics.

3. **Bunny as single vendor for storage + CDN.** Reduces operational surface and improves origin-shield hit ratio, but introduces vendor concentration. Mitigation: the Storage module is the only Bunny integration point; swapping to S3+CloudFront is localized to one module.

4. **JWT access tokens (15 min) vs longer-lived sessions.** Short tokens improve revocation speed but increase refresh chatter. Trade-off accepted: refresh endpoint is cheap and Redis-backed; the security posture is prioritized over marginal latency.

5. **No real-time recommendation model.** Feed ranking is deterministic (engagement-weighted recency). Trade-off: lower relevance vs lower operational and ethical risk; a learned ranker is a future TRD and must not be retrofitted ad hoc.

6. **Meilisearch as the sole search index.** No fallback to Postgres for full search quality; the trigram fallback is degraded mode only. Trade-off: operational simplicity vs a second index. Accepted given Meilisearch's reliability profile and the reconciliation job that rebuilds from Postgres.

7. **In-app notifications only (no push/email in Phase 2).** Reduces surface area and vendor dependencies. Trade-off: lower re-engagement. Push/email is deferred to a future TRD and will require a separate notification-channel abstraction.

8. **No service mesh initially.** mTLS between pods is not enforced. Trade-off: lower operational complexity vs weaker east-west security. Mitigation: the cluster network policy restricts pod-to-pod communication to declared pairs; a mesh is added when the first microservice extraction occurs.

9. **Denormalized counters.** `likeCount`/`followerCount` etc. improve read performance at the cost of write consistency. Trade-off accepted; a nightly reconciliation job detects drift, and the `@@unique` constraint prevents duplicate fact rows even if a counter update is lost.

10. **WCAG 2.2 AA, not AAA.** AAA is not achievable across all video content (captions quality depends on uploaders). Trade-off: target AA, expose "captions unavailable" honestly rather than ship non-compliant captions.

---

## 15. Acceptance Criteria

A release conforming to this TRD MUST satisfy all of the following. Each criterion is independently testable.

**AC-1 Route Parity.** All eleven Phase 1 routes render with the "Slate & Signal" design system and are reachable in the production deployment. Verified by an end-to-end Playwright suite that asserts visual tokens (`#0B0C0E` bg, `#3ECF8E` accent) on each route.

**AC-2 Interaction Parity.** Like, comment, save, follow, and report flows complete end-to-end against the NestJS backend and persist to PostgreSQL. Verified by integration tests that assert both the fact row and the denormalized counter update within the same transaction.

**AC-3 Video Lifecycle.** A video uploaded through the production upload flow reaches `PUBLISHED` within 5 minutes (p95) for a 60 s 1080p source, with HLS renditions at 240/480/720/1080p available on Bunny CDN. Verified by a synthetic upload probe.

**AC-4 Auth.** JWT access tokens expire at ≤ 15 min; refresh tokens rotate on use and are revoked on logout (subsequent use of a revoked refresh MUST return 401). Google OAuth and email/password both functional. Verified by auth integration tests.

**AC-5 Performance SLOs.** All metrics in Section 4.1 meet their targets under a 10,000-concurrent-user load test sustained for 30 minutes. Verified by k6 load test with RUM cross-check.

**AC-6 Availability.** A chaos test killing one backend pod, one worker pod, and one Redis replica produces no user-visible errors (requests retry/succeed within the SLO). Verified by a Litmus/Chaos Mesh experiment in staging.

**AC-7 Search.** `/discover` returns faceted results from Meilisearch at ≤ 120 ms p95; with Meilisearch intentionally down, the trigram fallback returns results with a `degraded: true` flag. Verified by fault-injection test.

**AC-8 Observability.** All services expose `/metrics`; the three golden-signal dashboards render live data; the five defined alerts fire correctly under synthetic fault conditions. Verified by a staged-fault drill.

**AC-9 Security.** Rate limits return 429 with `Retry-After` at the defined thresholds; all mutation endpoints reject invalid Zod payloads with 400; the admin surface returns 403 for non-moderator users; `ProductLink.url` rejects non-`https` schemes. Verified by security regression suite.

**AC-10 Backup/Restore.** A PostgreSQL backup taken in production restores to a staging cluster within RTO ≤ 4 h with ≤ 24 h RPO, demonstrated by a quarterly restore drill with a recorded runbook.

**AC-11 Accessibility.** An axe-core automated scan of all routes reports zero critical or serious WCAG 2.2 AA violations; keyboard navigation of the snap-scroll feed works with ArrowUp/ArrowDown and respects `prefers-reduced-motion`. Verified by CI axe scan + manual keyboard audit.

**AC-12 Build Pipeline.** `pnpm install && pnpm build && pnpm lint && pnpm typecheck && pnpm test` complete with zero errors on a clean runner in under 15 minutes. Verified by CI on every PR.

**AC-13 Monorepo Integrity.** A change to `packages/types` propagates to both `apps/web` and `apps/backend` typecheck within the same Turborepo run; no package publishes to an external registry. Verified by a contract test that mutates a shared type and asserts both apps fail typecheck until updated.

**AC-14 Idempotency.** Replaying a mutation with the same `Idempotency-Key` within 24 h returns the original response without duplicating the side effect. Verified by an integration test that posts the same like twice with one key.

**AC-15 Audit.** Every PII access and every moderation action appends a row to `AuditLog` with non-null `userId`, `action`, and `createdAt`. Verified by a test that triggers each action and asserts the audit row.

---

*End of TRD-001.*
