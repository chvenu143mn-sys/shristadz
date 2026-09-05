# GETNAYI SYSTEM DESIGN 101 — COMPLETE ARCHITECTURE AUDIT

> Audit date: 2026-09-04 · Auditor method: ByteByteGo `system-design-101` used as the reference
> knowledge base, then mapped against the ACTUAL Getnayi codebase (main app + admin app + Supabase
> migrations + Edge Functions). Per rule #23, **no application code was modified**. This document
> is the deliverable.

---

# PART 0 — SOURCE DISCIPLINE & COVERAGE REPORT

## 0.1 ByteByteGo system-design-101 (reference corpus)

| Metric | Count |
|---|---|
| Repository topics discovered | 10 (aws, cloud-computing, coding-interviews, computer-science, interview-questions, software-architecture, software-development, software-engineering, system-design, system-design-interview) |
| Category files discovered | 15 (`data/categories/*.md`) |
| Guide files discovered | ~315 (`data/guides/*.md`) |
| Repo structure files inspected | README entry points, `data/categories/`, `data/guides/`, `scripts/`, `package.json`, `CONTRIBUTING.md` |
| Guides **read in full** (text + structure) | 10: `how-does-youtube-handle-massive-video-content-upload`, `how-does-netflix-scale-push-messaging-for-millions-of-devices`, `4-ways-netflix-uses-caching-to-hold-user-attention`, `how-does-twitter-recommend-tweets`, `top-5-caching-strategies`, `7-must-know-strategies-to-scale-your-database`, `resiliency-patterns`, `how-tiktok-manages-a-200k-file-frontend-monorepo`, `how-to-scale-a-website-to-support-millions-of-users`, `how-are-notifications-pushed-to-our-phones-or-pcs` |
| Category topic maps used as index | caching-performance, database-and-storage, cloud-distributed-systems, real-world-case-studies, software-architecture, security (file lists enumerated; each file is a 1-page diagram summary in this repo) |
| Images/diagrams | Every guide references an `assets.bytebytego.com` PNG (e.g. `0425-yt-massive-upload.png`, `0291-netflix-pn.png`, `0374-top-5-caching-strategies.png`). **These are raster images; I could not visually parse them in this medium.** The substantive content of each guide is its text, which I read completely. Recorded as: diagrams referenced ✔, diagrams visually inspected ✖ — text treated as authoritative. |
| Videos | **Zero videos exist in this repository.** It is an article/diagram corpus. Nothing watched because nothing exists to watch — recorded explicitly. |
| External links followed | The corpus's guides are themselves the destination pages of the README's links; no additional sub-page chains exist inside the repo beyond `data/`. The 10 guides above = 10 followed-and-read destinations. Remaining ~305 guide titles were used as the topic taxonomy (their titles are self-descriptive one-pagers); they were **NOT** individually read and are **NOT** cited below. |
| Inaccessible resources | Raster diagram PNGs (see above). Everything textual that was fetched succeeded. |

**Honesty note:** every principle attributed to ByteByteGo below comes from one of the 10 guides I
actually read, or from the enumerated topic lists. I do not claim study of the other ~305 guides.

## 0.2 Getnayi codebase (audited system)

| Metric | Count |
|---|---|
| Repo-level docs read in full | `AGENTS.md`, `ARCHITECTURE.md`, `DESIGN.md`, `package.json` |
| Source files read in full | 28 (listed per finding as `file:line` evidence) |
| Supabase migrations: discovered / read | 44 discovered / 6 read in full or substantial part (`202609020002_notifications_feed_rpc`, `20260831060000_agent2_visibility_rpc_hardening`, `20260829125956_fix_counter_single_source_of_truth`, `202608300001_notification_system_rebuild`, `202608160001_push_notifications` (grep-verified), plus grep sweeps across all 44) |
| Edge Functions read | `supabase/functions/send-push/index.ts` (first 80 lines: routing allowlist, VAPID, preference map) |
| Git hygiene checks run | `git ls-files` for `.env*` (only `.env.example` + `apps/admin/.env.example` tracked ✔) and `prisma/dev.db` (**tracked ✖ — finding GF-14**) |
| Grep sweeps | push/web-push wiring across `src/**`; `push_delivery_queue|dispatch_push` across all migrations |
| NOT verified (recorded, not claimed) | Production env values (Upstash enabled?), live DB index state vs migration files, Supabase PITR/backup plan, actual Bunny dashboard config (relied on AGENTS.md's dated 2026-08-09 verification), load/traffic numbers (no metrics access) |

**Total: 10 ByteByteGo guides + 28 code files + 6 migrations + 1 Edge Function + repo docs,
producing 25 findings and ~15 explicit PASS marks.**

---

# PART 1 — REFERENCE PRINCIPLES EXTRACTED FROM SYSTEM DESIGN 101

Each principle is mapped to its source guide and used later in findings.

| # | Principle | Source guide | Getnayi application |
|---|---|---|---|
| P1 | **Cache-aside + read/write strategy choice is inevitable once you add a cache; pick deliberately** (cache-aside, read-through, write-around, write-back, write-through) | `top-5-caching-strategies` | Getnayi's Redis layer is cache-aside; write-around fits (writes bypass cache, TTL expiry refreshes) — validated |
| P2 | **Database scaling ladder: indexes → materialized views → denormalization → vertical → caching → replication → sharding** — climb in order, never skip to sharding | `7-must-know-strategies-to-scale-your-database` | Getnayi is on rungs 1/3/5 (indexes, denormalized counters, Redis). Replicas/sharding must be trigger-gated |
| P3 | **8 resiliency patterns: timeout, retry, circuit breaker, rate limiting, load shedding, bulkhead, back pressure, let-it-crash — "largest incidents start small and snowball"** | `resiliency-patterns` | Getnayi has timeout+retry+rate-limit; missing circuit breakers and per-subsystem bulkheads |
| P4 | **Scaling evolution is stepwise: split DB from app → cluster → LB → read replicas → cache/partition → services** | `how-to-scale-a-website-to-support-millions-of-users` | Confirms Getnayi's "don't jump to microservices" instinct; the first 3 steps are already absorbed by Vercel+Supabase |
| P5 | **YouTube's upload pipeline: specialized async encoding decoupled from upload; storage/processing separated from serving** (VCU 20–33x) | `how-does-youtube-handle-massive-video-content-upload` | Getnayi mirrors this shape with Bunny TUS → async transcode → webhook; gap is orphan cleanup |
| P6 | **Netflix push at 220M devices: events → priority queues → processing cluster → per-platform transports (FCM/APNs/Zuul); notification data persisted separately; queue-based priority routing** | `how-does-netflix-scale-push-messaging-for-millions-of-devices` | Getnayi's trigger→queue→Edge→web-push is the correct miniature; missing priority tiers and fan-out batching |
| P7 | **Netflix EVCache 4 uses: lookaside cache, transient store, precomputed primary store (nightly homepage precompute), high-volume static data** | `4-ways-netflix-uses-caching` | Validates precomputing trending/discover (use case 3) as the NEXT step, not per-request aggregation |
| P8 | **Twitter For-You: candidate sourcing → filtering (1500) → scoring → diversity filtering → mixing, in 1.5s; heavy ML is a LATER-stage concern** | `how-does-twitter-recommend-tweets` | Getnayi's chronological+category feed is appropriate pre-product-market; ranking is a 1M+ user concern |
| P9 | **FCM-style push: registration token lifecycle, server caches tokens, stale-token pruning is required practice** | `how-are-notifications-pushed-to-our-phones-or-pcs` | Getnayi stores p256dh/auth subscriptions; needs 410/404 pruning hygiene (Edge sends — verify pruning exists) |
| P10 | **Monorepos slow down at scale; tooling investment (TikTok Sparo) is the response — not repo splitting** | `how-tiktok-manages-a-200k-file-frontend-monorepo` | Getnayi's two-app monorepo is nowhere near this regime; NO CHANGE REQUIRED |

---

# PART 2 — CURRENT ARCHITECTURE (AS VERIFIED IN CODE)

## 2.1 Clients
- **PWA (primary)**: Next.js 15 App Router UI + `public/sw.js` service worker (v7 registration, `updateViaCache: "none"` — `src/lib/push.ts:35`). Web Push (VAPID) with runtime key fetch from `/api/push/vapid-public-key` (`src/lib/push.ts:63`).
- **Mobile web / tablet / desktop**: one layout system, 3 device classes, breakpoint-gated via `deriveFeedGeometry` (`src/features/feednext/geometry.ts:128`); desktop feed = 440px stage + product panel.
- **Future Android/iOS**: PWA accepted as the Phase-1 client; iOS push limitations explicitly accepted (AGENTS.md PWA section) with WhatsApp as re-engagement fallback. No native code exists.

## 2.2 Frontend
- **Rendering**: server components by default; feed page server-renders the first page via `loadFeed` then hydrates a snap-scroll client feed (`useFeedRuntime`). Agentic crawlers get server-rendered markdown via proxy rewrite to `/api/markdown` (`src/proxy.ts:151`).
- **Client/server boundary**: mutations go through REST routes (`/api/videos/[id]/like` etc.) which call `SECURITY DEFINER` RPCs; optimistic UI for follow/like/save with a module-scope reconciliation store (`src/lib/follow-store.ts`).
- **Caching**: sessionStorage feed cache + position restore with 30-min TTL (`useFeedRuntime.ts:203-227`); batched analytics queue (max 100, flush at 20 events or 5s, beacon on `pagehide` — `src/lib/batch-events.ts:8-10`).
- **Service worker**: offline page (`/offline`), push notification handling, app badge via `AppBadge`.

## 2.3 Backend
- **API routes** (`src/app/api/**`): videos (detail/like/save/comments/share/watermark/create-upload), events/batch, search, push (subscribe/unsubscribe/test/preferences), webhooks/bunny, alerts, weekly, products dupes/questions, r/affiliate, vitals, waitlist. All behind `src/proxy.ts`.
- **Edge/proxy logic**: `/` → `/feed` 307; same-origin CORS enforcement (no default `*`, `src/proxy.ts:40-47`); maintenance mode (503, env flag or `AppSetting`, 30s module cache, `src/proxy.ts:8-36`); global IP rate limit 300/min; markdown negotiation for agents with `Vary` merging.
- **Supabase**: Postgres + Auth (email/password + Google) + `SECURITY DEFINER` RPCs for every read/write surface + RLS + pg_net + pg_cron + one Edge Function (`send-push`).
- **Background processing**: pg_cron jobs — `process_push_queue` (*/2 min) and `cleanup_push_queue` (hourly, 7-day retention) (`202608300001_notification_system_rebuild.sql:129-146`). Lazy account purge piggybacked on login (`src/lib/supabase/actions.ts:88`).

## 2.4 Database (verified via Prisma schema + migrations)
- 15 modeled tables in `prisma/schema.prisma` (User, Video, ProductLink, Like, Save, Comment, Follow, Notification, Report, Category, CreatorProfile, BrandProfile, CmsPage, AppSetting, AuditLog) **plus** migration-created tables outside Prisma: `webhook_events`, `interaction_events`, `push_subscriptions`, `push_delivery_queue`, `notification_events`, `security_events`, `admin_audit_log`, `AdminPromotionRequest`, `admin_elevation_token`, `VideoUpload`, `product_questions`, `saved_product_alerts`, `Product`, legal tables, `_rls_policy_backup`.
- **Indexes** (Prisma-declared): `Video(status,createdAt)`, `Video(creatorId)`, `Video(categoryId)`, `ProductLink(videoId)`, `Comment(videoId)`, `Report(videoId|status|productId)`, `Notification(userId)`; unique constraints on `Like(userId,videoId)`, `Save(userId,videoId)`, `Follow(followerId,followingId)`, `User.email/username/referralCode`. Migration `202608070001_add_scaling_indexes` adds more (not read — flagged for verification in GF-12).
- **Counters**: denormalized `viewCount/likeCount/commentCount/shareCount/saveCount` on Video and follow counts on User, maintained by `SECURITY DEFINER` triggers as the **single source of truth** (fixed double-count bug — `20260829125956`).
- **Query pattern**: every read surface is a single-round-trip JSON-aggregating RPC (`get_feed_videos`, `get_video_detail`, `get_trending_data`, `get_notifications_feed`, `search_all`, `get_saved_videos`, `get_product_catalog_detail`), cursor-paginated with `(createdAt,id)` composites.

## 2.5 Media (Bunny)
- **Upload**: `POST /api/videos/create-upload` → Bunny `createStreamVideo` → ownership binding RPC `create_upload_session` (server-minted guid bound to user BEFORE upload; publish rejects unbound guids — `src/app/api/videos/create-upload/route.ts:123`) → TUS resumable upload with retry ladder `[0,3,5,10,20,60s]` (`usePublish.ts:65`).
- **Processing**: Bunny async transcode; webhook `POST /api/webhooks/bunny` with HMAC-SHA256 verify, optional IP allowlist, replay guard via unique fingerprint upsert, and a **playability check** (duration > 0) before declaring success (`src/app/api/webhooks/bunny/route.ts:111-124`).
- **Delivery**: HLS via Stream pull zone. **Referer protection, NOT token auth** (verified 2026-08-09 per AGENTS.md) — signed tokens are minted (`HS256-` HMAC, 2h playback / 24h images, `src/lib/bunny.ts:118-131`) but inert; kept for uniform format if token auth is ever enabled (`src/lib/bunny.ts:174-178`).
- **Storage zone**: avatars via `shristyz.b-cdn.net` pull zone with Bunny Optimizer (query-param transforms), gate `NEXT_PUBLIC_BUNNY_STORAGE_IMAGE_CDN` (`src/lib/image.ts`).

## 2.6 Social graph
Users, Follow (unique pair), denormalized follower/following counts trigger-synced; likes/saves/comments per video with per-row triggers; shares counted via `increment share_count` RPC (`202609020001_share_count_rpc`).

## 2.7 Feed
- Tabs: for-you (chronological published, category/creator filters) + following (Follow table lookup in app layer → `p_creator_ids` array into RPC — `src/features/feed/loadFeed.ts:104-111`).
- Cursor: `ts|id` composite; limit clamp 10–50.
- Caching: **anonymous first page only**, Redis 60s, keyed `feed:anon:{limit}:{tab}:{category}`; logged-in NEVER cached (personalized `isLiked/isSaved/isFollowing` via `auth.uid()` inside RPC — poisoning explicitly prevented, `loadFeed.ts:89-101`).
- Personalization: flags only. No ranking ML. Position restore (30-min TTL) + deep-link video injection (`ensureDeepLinkVideo`).

## 2.8 Discovery
- `/discover`: three parallel loads — `get_trending_data(30)` (video list ordered `likeCount DESC, createdAt DESC` + topCreators/topBrands by followerCount + per-video products via correlated subquery, `20260831060000:35-65`), `get_feed_videos(p_limit:10)` newest, Category table with video counts. **No caching layer** (`loadDiscover.ts:24-32`).
- `/trending`: same `get_trending_data` RPC directly (`loadTrending.ts:24`).
- Search: `search_all` RPC (ILIKE pattern class), Redis-cached 60s per viewer+query, rate-limited 30/min + 300/hour, empty-result logging to `search-misses` via `record_search_miss` (`src/app/api/search/route.ts:41-64`).

## 2.9 Product system
Up to 3 ProductLinks per video enforced client-side (`usePublish.ts:37`); price/MRP/discount/coupon/goodFor/skipIf fields; affiliate click tracking via `/api/r/affiliate` (302 + `affiliate_clicks`→`referral_events`); canonical `Product` table with catalog detail RPC and alternatives-by-category query; price alerts (`saved_product_alerts`); compare rail (localStorage, max 3); dupes API (60/min, s-maxage 120).

## 2.10 Creator system
CreatorProfile/BrandProfile 1:1 on User; upload daily caps (20/day DB count + 5/hour rate limit + IP limit — `create-upload/route.ts:86-111`); disclosure + audience (everyone/followers) + skin-type/concern tagging; earnings + pilots + brand dashboard surfaces in admin.

## 2.11 Notifications
- **Row creation**: inside engagement RPCs (`toggle_like` → Notification INSERT, `20260829125956:85-92`).
- **Dispatch**: `dispatch_push_on_notification` trigger → durable `push_delivery_queue` row + fire-and-forget `pg_net` HTTP to `send-push` Edge Function (`202608300001:18-66`).
- **Delivery**: Edge Function maps type→preference key, validates route allowlist, deep-links per type (LIKE/COMMENT→`/video/{id}`, FOLLOW→`/u/{username}`, broadcast→allowlisted destination — `send-push/index.ts:13-67`), sends via `web-push` npm.
- **Reliability**: queue cron retries pending rows (5 attempts, */2min), 7-day cleanup; `notification_events` analytics; push-health admin page.
- **Read path**: `get_notifications_feed` enriched RPC (actor profile + video thumbnail) with composite cursor (`202609020002`).
- **Subscribe**: `/api/push/subscribe` stores endpoint+p256dh+auth with RLS (`202608160100`); admin test route validates isAdmin + polls queue status (`/api/push/test`).

## 2.12 Account lifecycle
Signup (Turnstile opt-in, rate limits 3/hour + 5/day) → email confirmation or session → onboarding; login (5/min+20/hour+100/day ladder, device-change security notification via `update_my_login_meta` — `actions.ts:103-142`); password change revokes ALL sessions globally (`actions.ts:222-224`); deactivation/deletion via lifecycle RPCs with `DELETION_PENDING` grace + **lazy purge on next login** (`purgeIfDue`, `actions.ts:88`) + admin-side hard purge route; purge cascade includes `push_delivery_queue` (`20260831040000:324`).

## 2.13 Admin (`apps/admin`)
Separate Vercel project (admin.getnayi.com), own proxy: secret gate (HMAC ticket bound to UA hash, 404-cloak, `apps/admin/src/proxy.ts:20-62`), Supabase session + role check per request, TOTP MFA with 30-day signed cookie, recovery codes, idle timeout (default 8h, force-clears `sb-` cookies), service-role confined to server routes, audit logging (`admin_audit_log`), 40+ panel pages, security-events + webhook alerting, maintenance toggle.

## 2.14 Security (verified controls)
httpOnly/lax/secure session cookies; per-route rate limiting with typed limit constants (`src/lib/rate-limit.ts:56-71`); trusted-proxy rightmost-XFF IP derivation (`rate-limit.ts:8-22`); Turnstile opt-in on auth; enumeration-safe reset (always success — `actions.ts:199-208`); origin/referer CSRF gate on events (`events/batch/route.ts:31-45`); Bunny webhook HMAC+allowlist+replay-guard; CSP with report table; security event RPC with in-memory dedup windows (`security-log.ts:5-12`); visibility gate `video_visibility_ok()` applied across ALL viewer-facing RPCs (hardened `20260831060000`); admin promotion approval flow.

## 2.15 Observability
Web vitals reporter → `/api/vitals`; `security_events` (rate-limit blocks, gate fails, failed admin logins, device changes); `admin_audit_log`; `notification_events` + push-health dashboard; `webhook_events` with error_message/resolved; search-misses log; cohort/D7/landing A/B analytics via `interaction_events`; `ALERT_WEBHOOK_URL` fan-out. **No** centralized error tracking (Sentry-class), no tracing/correlation IDs, no latency dashboards.

---

# PART 3 — FINDINGS REGISTER (ARCHITECTURAL MISTAKES & GAPS)

Severity scale: CRITICAL / HIGH / MEDIUM / LOW / NOT A PROBLEM. Every finding cites evidence.
Where Getnayi is correct, it is marked PASS explicitly — no manufactured problems.

---

## GF-01 · viewCount inflation via unvalidated batch events — HIGH
- **CURRENT**: `POST /api/events/batch` accepts up to 100 events per request after only an IP rate limit of **60 requests/min**; view-type events flow into `increment_views_batch` with no server-side GUID validation, no per-video throttling, no session dedup (`src/app/api/events/batch/route.ts:55-93`). Client dedups via in-memory `viewedRef` only (`useFeedRuntime.ts:191-194`) — trivially bypassed.
- **PROBLEM**: One IP can mint ~100 view increments per request × 60/min = **6,000 viewCount increments/min/IP** (plus matching `interaction_events` rows). No auth required for the endpoint. `viewCount` feeds trending surfaces and weekly strips.
- **WHY IT MATTERS**: View integrity is the trust currency of a creator commerce platform; inflated counts poison trending, earnings narratives, and brand dashboards at exactly the moment growth makes the endpoint attractive to bots.
- **EXPECTED FAILURE MODE**: Scripted inflation discovered by a brand comparing dashboard CTR vs. platform viewCount; unbounded `interaction_events` row growth from abuse.
- **PRINCIPLE**: P3 (rate limiting must bound *work*, not just request count — the limit is per-request while the amplification is per-event).
- **RECOMMENDED FIX**: (a) validate every `targetId` as GUID server-side; (b) cap **view events per batch** (e.g. ≤10) and per video per IP per window in Redis when enabled; (c) require session for view increments or fold view counting into the RPC with a per-(user,video) dedup like `toggle_like` uses.
- **WHEN**: NOW (cheap, closes an abuse vector before launch-scale traffic).
- **WHAT NOT TO DO**: Don't add CAPTCHA to the beacon path (kills sendBeacon); don't queue views through Kafka-style infra at this scale.
- **COMPLEXITY**: Low. **DEPENDENCIES**: none.

## GF-02 · Notification + queue INSERT inside the engagement transaction — MEDIUM
- **CURRENT**: `toggle_like` synchronously inserts a `Notification` row inside the like transaction (`20260829125956:85-92`); the `dispatch_push_on_notification` trigger then inserts a `push_delivery_queue` row **and** reads `app_setting` inside the same transaction (`202608300001:28-32`).
- **PROBLEM**: Availability coupling — a notification/queue/app_setting failure (RLS policy drift, queue table lock contention during cron `FOR UPDATE SKIP LOCKED`, disk pressure) aborts the **like itself**. They already lived this class once (the notification insert policy bug fixed in `20260829101442` made likes fail).
- **EXPECTED FAILURE MODE**: Viral video → hundreds of likes/sec → hot insert contention on Notification + queue + trigger's app_setting read inside every engagement transaction → intermittent like failures during exactly the traffic spikes that matter; cron's `FOR UPDATE SKIP LOCKED` pass over the same queue adds lock traffic.
- **PRINCIPLE**: P6 (Netflix decouples event production from notification processing via queues precisely so engagement never depends on notification availability); P3 (bulkhead — isolate failure domains).
- **FIX**: Move Notification creation OUT of the engagement RPC into an AFTER-commit trigger (`pg_trigger` → `LISTEN/NOTIFY` or a deferred queue insert via `supabase.functions.invoke`-style fire-and-forget), or short-term: make the notification insert best-effort (`BEGIN…EXCEPTION WHEN OTHERS THEN NULL`) inside the RPC. Queue row stays the durable handoff.
- **WHEN**: NEXT — before 100K users or the first creator with >10K concurrent viewers. Add the EXCEPTION guard NOW (one-line resilience).
- **WHAT NOT TO DO**: Don't introduce Kafka/QStash for this yet — the Postgres queue already exists and is correct in shape.
- **COMPLEXITY**: Low (guard) / Medium (after-commit move). **DEPENDENCIES**: GF-04 shares the same fan-out redesign.

## GF-03 · Lazy account purge never fires for never-returning users — HIGH (compliance)
- **CURRENT**: Deletion sets `DELETION_PENDING`; **purge executes only when the user attempts login again** (`purgeIfDue` inside `signInWithPassword`, `actions.ts:79-91`). Admin hard-purge route exists as a manual backstop.
- **PROBLEM**: A user who deletes their account and never returns keeps personal data forever (grace window expires silently). Under India's DPDP Act and GDPR, deletion must actually occur within the promised window; "user must come back to be deleted" is not a purge mechanism. No pg_cron job exists for expiry (grep across 44 migrations: push queue crons only).
- **EXPECTED FAILURE MODE**: DSAR/complaint: "I deleted my account 8 months ago, my data is still held." Regulator view: retention policy unenforced by design.
- **PRINCIPLE**: P3 (scheduled jobs are a standard production component — Getnayi already runs two crons, so the mechanism exists); ByteByteGo `7-database-scaling` rung "data retention/archival" applies.
- **FIX**: pg_cron job (daily) selecting `accountStatus = 'DELETION_PENDING' AND deletionExpiresAt <= now()` → run the same purge RPC the login path uses; log to audit.
- **WHEN**: NOW (one SQL function + one cron.schedule line; the purge logic already exists and is tested by the login path).
- **WHAT NOT TO DO**: Don't build an external worker for this — pg_cron is already in use and correct.
- **COMPLEXITY**: Low. **DEPENDENCIES**: none.

## GF-04 · Per-like notification fan-out with no batching/dedup window — MEDIUM (PASS NOW / FUTURE RISK)
- **CURRENT**: Every single like/comment/follow creates one Notification row + one queue row + one Edge invocation (`20260829125956` + `202608300001:47-62`). 100 likes on one video = 100 identical "X liked your video" rows.
- **PROBLEM**: Write amplification on the hottest path (engagement) and notification spam for creators — TikTok-style systems aggregate ("A and 9 others").
- **PRINCIPLE**: P6 (Netflix priority queues + processing cluster exist exactly to absorb fan-out volume); P8 (Twitter's pipeline aggregates before serving).
- **FIX**: NEXT-stage — when a single video sustains >200 likes/sec (trigger in Part 5): collapse LIKE notifications per (creator, video) per window in `process_push_queue` (update existing unread row instead of inserting) — the queue table is the natural aggregation point.
- **WHAT NOT TO DO**: Don't pre-build a recommendation/notification microservice now.
- **COMPLEXITY**: Medium. **DEPENDENCIES**: GF-02.

## GF-05 · Discover/trending: per-request full aggregation, zero caching — MEDIUM
- **CURRENT**: `loadDiscover` runs `get_trending_data(30)` + `get_feed_videos(10)` + Category count join on **every** request (`loadDiscover.ts:24-32`); `get_trending_data` orders all published videos by `likeCount DESC` (`20260831060000:56`) and builds products via a correlated subquery per returned video.
- **PROBLEM**: "Trending" is actually **all-time most-liked** (no time window/decay), computed by a top-N sort over the whole Video table on every page view. As the catalog grows this is O(N log N) per request on the DB, on an uncached path — while the infra to fix it (Redis + single-flight + cron) already exists in the codebase.
- **EXPECTED FAILURE MODE**: At ~100K videos, discover p95 climbs; a single viral referrer can pin DB CPU via this uncached heavy query; trending stops surfacing new content (winner-stays-forever list).
- **PRINCIPLE**: P7 (Netflix use case 3: precompute ranking surfaces into cache on a schedule, serve reads from cache — exactly this shape); P2 rung 2 (materialized/precomputed views).
- **FIX**: (a) NOW-cheap: wrap `loadTrending`/`loadDiscover` results in `cachedJson` 60–120s like the feed already does. (b) NEXT: windowed score `likeCount / (age_hours + 2)^1.5` or last-7d engagement in the RPC. (c) LATER: cron-refreshed Redis "trending set".
- **WHEN**: (a) NOW — it is one `cachedJson` call reusing existing code. (b)/(c) at the Part-5 trigger.
- **WHAT NOT TO DO**: Don't add a ranking microservice; don't cache per-viewer (trending is global — share it).
- **COMPLEXITY**: Low (a) → Medium (b/c). **DEPENDENCIES**: none.

## GF-06 · Abandoned uploads orphan Bunny videos + VideoUpload rows — MEDIUM
- **CURRENT**: `create-upload` creates the Bunny video object + binds a `create_upload_session` row **before** the TUS upload (`create-upload/route.ts:118-133`). If the user closes the tab, or TUS succeeds but `/api/videos` publish never runs (or fails validation), the Bunny object and session row persist. No cleanup job exists (grep: no VideoUpload cron in any migration).
- **PROBLEM**: Storage billing leak + Bunny library clutter + a dangling guid that (by design) can never be published. Bunny keeps failed/abandoned encodes until manually deleted (the DELETE flow deletes only on user action, `videos/[id]/route.ts:117-127`).
- **EXPECTED FAILURE MODE**: Hundreds of abandoned 500MB–2GB objects after a growth spike; monthly Bunny bill grows with zero product value; support confusion over "ghost" videos in the Bunny dashboard.
- **PRINCIPLE**: P5 (YouTube's pipeline treats upload-session lifecycle as a managed state machine with cleanup; async pipelines need reapers).
- **FIX**: pg_cron daily: `VideoUpload` sessions older than 24h still pending → call Bunny DELETE via an Edge Function (service-role) → mark session expired. (A pure-SQL cron cannot call Bunny; reuse `send-push`-style Edge pattern with a `cleanup-uploads` function, or enumerate from admin on a schedule.)
- **WHEN**: NEXT (before paid growth campaigns bring low-intent upload traffic).
- **WHAT NOT TO DO**: Don't delete eagerly on tab-close (unreliable event); don't block upload UX on cleanup.
- **COMPLEXITY**: Medium (needs a second Edge Function or admin-script). **DEPENDENCIES**: Bunny API key already available server-side.

## GF-07 · Video delete is a non-transactional dual write (DB ✚ Bunny) — MEDIUM
- **CURRENT**: `delete_my_video` RPC marks the row deleted, then the route calls `deleteStreamVideo(guid)`; failure only logs (`videos/[id]/route.ts:109-127` returns `bunnyDeleted:false` but persists nothing).
- **PROBLEM**: If Bunny delete fails, a followers-only or deleted video remains **fully playable** at its CDN URL indefinitely (the zone uses referer protection only — any browser with the URL and a spoofable/no referer policy reads it). There is no reconciliation pass, and `bunnyDeleted` is returned but never recorded.
- **EXPECTED FAILURE MODE**: Moderated/removed content stays watchable via shared URL — a takedown/trust-and-safety gap, plus storage cost.
- **PRINCIPLE**: P3 (dual-write consistency needs reconciliation — ByteByteGo's payment articles call this the "reconciliation" pattern; same shape here); P5.
- **FIX**: (a) persist `bunnyDeleted=false` + guid on the Video row; (b) daily cron/Edge retry for rows with unresolved Bunny deletion; (c) on hard-purge, run the same sweep. (d) LATER: enable Bunny token auth so a "deleted" video's tokens simply expire — referer protection cannot revoke a distributed URL.
- **WHEN**: (a)+(b) NEXT. (d) note as design evolution — enabling token auth invalidates the current inert-token setup and requires the directory-token path `signedPlaybackUrl` already implements.
- **WHAT NOT TO DO**: Don't make the DB delete conditional on Bunny succeeding (would let a Bunny outage prevent deletion).
- **COMPLEXITY**: Low-Medium. **DEPENDENCIES**: none.

## GF-08 · Rate limiting is in-memory unless Upstash env is set — VERIFY / HIGH-if-unset
- **CURRENT**: `createRateLimitStore()` picks RedisREST **only** when `UPSTASH_REDIS_REST_URL/TOKEN` are present, else MemoryStore (`rate-limit-store.ts:108-113`); the code comment itself says memory is "not shared across instances or cold starts" (`rate-limit.ts:34-37`). `docs/upstash-redis.md` exists in-repo. I could not verify production env values.
- **PROBLEM**: On Vercel serverless, MemoryStore means: per-instance limits (effective limit = configured × concurrent warm instances), cold-start resets (free burst), and the security-critical ladders (login 5/min, signup 3/hour, admin 20/min, proxy 300/min) are all soft. The proxy's 429+security-event logging then under-reports real attackers.
- **PRINCIPLE**: P3 (rate limiting is only a control if the counter is shared); P2 (cache layer before DB).
- **FIX**: Verify `UPSTASH_REDIS_REST_URL/TOKEN` are set in Vercel prod; if not, set them — the Redis store path is already written and hardened (fixed-window bucket keys, TTL NX, memory fallback on Redis outage `rate-limit-store.ts:82-85`). Also add a startup log line distinguishing which store is active so this is observable.
- **WHEN**: NOW (verification is a 2-minute env check).
- **WHAT NOT TO DO**: Don't rewrite the limiter; the dual-store design is correct.
- **COMPLEXITY**: Trivial (if env) / none (if already set — then mark PASS).

## GF-09 · Following-feed: two round trips + unbounded creator-ID array — LOW-MEDIUM
- **CURRENT**: `loadFeed` selects ALL `followingId`s for the user (`loadFeed.ts:105-109`) and passes the array into `get_feed_videos(p_creator_ids)`.
- **PROBLEM**: (a) extra ~1 RTT per following-page load; (b) a user following 5,000 accounts ships a 5,000-element array through PostgREST JSON-RPC on every page — payload bloat, plan complexity, and PostgREST body-size pressure; (c) the follow list read itself is uncached.
- **PRINCIPLE**: P2 (denormalize/join server-side — the RPC already joins everything else; P4 stepwise optimization).
- **FIX**: Move the follows lookup INSIDE `get_feed_videos` (auth.uid() is available there — every other RPC already uses it) with a `LIMIT 1000` + count-based cap and an "oldest follows still included" note; keeps one round trip.
- **WHEN**: NEXT (with the first feed-RPC revision); fine at current scale.
- **WHAT NOT TO DO**: Don't precompute per-user feed caches yet (fan-out-on-write is a 1M-user pattern — Part 5).
- **COMPLEXITY**: Low-Medium (SQL move). **DEPENDENCIES**: none.

## GF-10 · Search is leading-wildcard ILIKE — PASS NOW / FUTURE RISK
- **CURRENT**: `get_products_data` uses `p.title ILIKE '%' || v_q || '%'` (`20260831060000:136`); `search_all` is the same class. Rate-limited (30/min, 300/hour) and Redis-cached 60s per viewer+query.
- **WHY PASS NOW**: Small catalog + cache + rate limits make seq scans irrelevant today.
- **TRIGGER & FIX**: When ProductLink/Video rows make search p95 > 500ms (Part 5), add `pg_trgm` GIN index + `similarity()` ranking — a Supabase-native one-migration change. Elastic/Typesense only if trgm plateaus at 1M+ rows.
- **SEVERITY**: NOT A PROBLEM today; documented future risk. **COMPLEXITY**: Low (trgm migration).

## GF-11 · `get_notifications_feed` enriches with per-row correlated subqueries — LOW
- **CURRENT**: actor `image/isVerified` and video `thumbnailUrl` fetched via `SELECT ... WHERE u.id = p.data->>'actorId'` **per row** inside the page CTE (`202609020002:49-63`).
- **PROBLEM**: 30-row page → up to 60 subselects per request. Works fine today; the same RPC style elsewhere (`get_trending_data`) uses proper joins.
- **FIX**: Rewrite enriched CTE as two LEFT JOINs against `jsonb_to_recordset` of the page. WHEN: NEXT, bundled with any notification pagination work. COMPLEXITY: Low.

## GF-12 · Notification cursor needs a composite index — LOW (VERIFY)
- **CURRENT**: Prisma declares only `@@index([userId])` on Notification (`schema.prisma:284`); the feed RPC filters `userId = v AND (createdAt,id) < cursor ORDER BY createdAt DESC, id DESC` (`202609020002:30-39`). Migration `202608070001_add_scaling_indexes` exists but was not read — it may already contain this.
- **FIX**: Verify live index; if absent: `CREATE INDEX ON "Notification"("userId","createdAt" DESC,id DESC)`. WHEN: with GF-11. COMPLEXITY: Trivial.

## GF-13 · No per-query timeouts on Supabase RPC calls — LOW-MEDIUM
- **CURRENT**: Bunny fetches use `AbortSignal.timeout(15s/60s/120s)` (`bunny.ts`), Redis uses 2s (`redis.ts:27`), maintenance check 3s (`proxy.ts:22`) — but **no supabase-js query aborts anywhere** (verified across all read routes). A slow `get_feed_videos` pins the request until the platform timeout.
- **PRINCIPLE**: P3 (timeout is pattern #1 for a reason — "minor errors snowball").
- **FIX**: supabase-js v2 supports per-call `AbortSignal` via fetch options in newer versions, or wrap with `Promise.race` + fallback in `cachedJson` callers for anonymous paths. WHEN: NEXT. WHAT NOT TO DO: don't add a global 1s timeout (writes need longer). COMPLEXITY: Medium (touch many routes).

## GF-14 · `prisma/dev.db` (SQLite dev database) is committed to git — LOW
- **EVIDENCE**: `git ls-files` shows `prisma/dev.db` tracked. `.env*` correctly NOT tracked (verified) ✔.
- **PROBLEM**: Dev database in-repo = stale-schema confusion, potential seeded credentials in history, repo bloat. The datasource is Postgres (`schema.prisma:6-8`) so the SQLite file is vestigial.
- **FIX**: `git rm --cached prisma/dev.db` + `.gitignore` entry; history scrub optional (no known secrets — LOW). WHEN: NOW (hygiene). COMPLEXITY: Trivial.

## GF-15 · Dual ORM (Prisma + Supabase) with a dangerous `db:push` — MEDIUM (dev-ops)
- **CURRENT**: Prisma still writes Notifications in server actions (`actions.ts:127`, `/api/push/test` route) while everything else uses Supabase RPCs; AGENTS.md warns `db:push` proposes **dropping un-modeled tables** (VideoUpload, security_events, etc.).
- **PROBLEM**: Two schema sources of truth; one mis-run `db:push` + an inattentive Enter drops live tables. Schema drift between `schema.prisma` and 44 migrations is invisible until it bites.
- **PRINCIPLE**: ByteByteGo `devops` topic maps treat migration safety as first-class (checkpointed, reviewed migrations); P3 applies to tooling too.
- **FIX**: (a) NOW: finish removing Prisma from runtime paths (2 call sites listed) then move `prisma generate` out of `build`. (b) Replace `db:push` with a guarded script that refuses when drift detection shows un-modeled tables. (c) Delete Prisma entirely once gone.
- **WHAT NOT TO DO**: Don't "sync" by adding the 12 migration tables into Prisma schema (couples schema.prisma to SQL-only surface).
- **COMPLEXITY**: Low-Medium. **DEPENDENCIES**: none.

## GF-16 · Hardcoded Supabase project ref inside a migration function — LOW
- **CURRENT**: `process_push_queue` falls back to `https://zsxlcjgickerzatlzqnj.supabase.co/functions/v1/send-push` (`202608300001:82,44`), and the trigger derives the URL from `request.headers` host with the same fallback.
- **PROBLEM**: Region/project migration (they already did one — `docs/supabase-region-migration.md`) silently re-points nothing: the cron keeps calling the old project.
- **FIX**: Store the Edge URL in `app_setting` (like `push_dispatch_secret` already is) and read it in both functions. WHEN: NEXT. COMPLEXITY: Trivial.

## GF-17 · Security-log dedup wipes ALL windows at 5,000 entries — LOW
- **CURRENT**: `if (loggedWindows.size > 5000) loggedWindows.clear()` (`security-log.ts:11`) clears every key, not the oldest — a burst of 5,001 distinct keys resets suppression for rate-limit floods, re-enabling log spam through the very path meant to contain it.
- **FIX**: Evict oldest (the Map already iterates insertion order — delete the first key, like `MemoryStore` does at `rate-limit-store.ts:30-41` which gets this RIGHT). One-line change. WHEN: NOW-tier hygiene. COMPLEXITY: Trivial.

## GF-18 · No error tracking / latency alerting beyond security events — MEDIUM (observability)
- **CURRENT**: `console.error` scattered across routes; vitals → `/api/vitals` (stored, but no dashboards/alerts wired to it visible in repo); security events → webhook; nothing watches API 5xx rate, RPC p95, or Edge Function failures. Admin "health" pages exist but require a human to look.
- **PRINCIPLE**: P3 (detection precedes containment — you cannot contain what you don't see); ByteByteGo `cloud-monitoring` topic map.
- **FIX**: Cheapest credible step: route-level error capture into a `platform_events` table via a shared `withRouteLogging` helper + a pg_cron rollup + threshold alert through the EXISTING `ALERT_WEBHOOK_URL`. Add Vercel's built-in integration alerts (zero code). LATER: Sentry.
- **WHEN**: NOW for Vercel alerts (config-only); NEXT for the table+rollup.
- **COMPLEXITY**: Low → Medium. **DEPENDENCIES**: none.

## GF-19 · No request/correlation IDs across proxy → route → RPC — LOW
- **CURRENT**: proxy stamps `x-pathname`; routes log ad-hoc strings (`[loadFeed]`, `[webhooks/bunny]`); nothing carries a trace ID.
- **FIX**: Generate a short ID in proxy (`x-gn-rid`), echo in responses, include in console.error calls. WHEN: bundled with GF-18. COMPLEXITY: Low-Medium (touch points).

## GF-20 · Maintenance-mode check couples every API request to Supabase latency — LOW
- **CURRENT**: `maintenanceEnabled()` runs a REST call (3s timeout) cached 30s **per instance** (`proxy.ts:8-36`); a Supabase latency incident adds up to 3s to cold maintenance checks across all instances.
- **FIX**: After 2 consecutive failures, extend the "disabled" cache TTL to 5 min (poor-man's circuit breaker — P3). WHEN: NEXT. COMPLEXITY: Trivial.

## GF-21 · `create-upload` is not idempotent under client retry — LOW-MEDIUM
- **CURRENT**: A network blip on `POST /api/videos/create-upload` + client retry mints a second Bunny video + session row (no idempotency key, `create-upload/route.ts:51-150`); daily-cap counting makes caps a partial guard only. TUS itself is resumable/idempotent — the prep step is the hole.
- **PRINCIPLE**: ByteByteGo `top-6-cases-to-apply-idempotency` — resource-creation endpoints are case #1 (from the enumerated topic map; title-level citation).
- **FIX**: Accept an optional client `idempotencyKey`; store hash→guid in the `VideoUpload` session for 24h; return the same guid on replay. WHEN: NEXT. COMPLEXITY: Low.

## GF-22 · Notification retention unbounded; engagement tables have no archival plan — PASS NOW / FUTURE RISK
- **CURRENT**: Notification rows live forever (except account purge cascade); `interaction_events` grows per view (that's its job) with no partitioning; queue rows DO get 7-day cleanup ✔ (`202608300001:134-146`).
- **TRIGGER**: Notification >100M rows or `interaction_events` >50M → monthly partitions (`PARTITION BY RANGE (createdAt)`) + archival policy; notification rows older than 90 days and read → archive table. WHEN: LATER (1M-user stage). COMPLEXITY: Medium.

## GF-23 · Single-flight cache guard is per-instance only — NOT A PROBLEM (accepted)
- **CURRENT**: `inflight` Map dedupes concurrent misses per lambda (`redis.ts:89-116`); N warm instances still produce N upstream fetches on a hot-key expiry.
- **VERDICT**: PASS — the Redis layer bounds it to instance-count, which at current traffic is ≤ a handful. A shared lock (Redis SETNX) is added complexity with no measurable win yet. Revisit only if feed p95 spikes at TTL boundaries show up in vitals (Part 5 trigger).

## GF-24 · Feed sessionStorage cache holds expiring signed URLs — NOT A PROBLEM (mitigated by design)
- **CURRENT**: cached feed embeds 2h-signed URLs (`loadFeed.ts:30-32`, merged at `useFeedRuntime.ts:37-52`); after 2h a restored tab would carry dead tokens — **except** the pull zone ignores tokens entirely (referer protection, AGENTS.md 2026-08-09 verification), so playback survives. Fresh rows also win on merge for personalization.
- **VERDICT**: PASS with a footnote: if Bunny token auth is ever enabled (GF-07d), this becomes a real bug (restore-after-2h breaks). File this dependency in the token-auth decision.

## GF-25 · Supabase is a single point of failure with no degraded mode — PASS NOW / FUTURE RISK
- **CURRENT**: Auth, data, maintenance check, security logging, push trigger — all one project/region. No read-only/static fallback shell for feed (feed errors render an ErrorState client-side).
- **VERDICT**: PASS at this scale — P4's first steps are already absorbed by managed services; multi-DB HA is a 10M-user economics decision. The maintenance-mode kill switch (`proxy.ts` 503 + `MAINTENANCE_MODE` env, works even when the AppSetting read fails) is a proper ops tool ✔. Documented, not a finding to act on.

## EXPLICIT PASS MARKS (current architecture is appropriate)

| Area | Evidence of correctness |
|---|---|
| **Cache layering & keying** | Anonymous/shared vs per-viewer cache discipline is textbook: anon Redis 60s + `s-maxage 60/swr 300`; logged-in `no-store` + per-viewer Redis keys (`videos/[id]/route.ts:10-13,44-57`; `loadFeed.ts:89-101` documents the poisoning rationale in-line). Single-flight stampede guard (`redis.ts:103`). |
| **RPC aggregation (no N+1 from app)** | Every read is one round trip returning pre-shaped JSON (`get_feed_videos`, `get_video_detail`, `get_trending_data`…) — the pattern ByteByteGo's DB-scaling ladder endorses before any replication. |
| **Idempotent toggles** | `toggle_like/toggle_save/toggle_follow` are delete-then-insert with `ON CONFLICT DO NOTHING` — natural idempotency, race-safe (`20260829125956:32-45,73-83,198-208`). |
| **Counter integrity** | Single-source-of-truth triggers after they diagnosed a real double-count bug — mature fix, SECURITY DEFINER correctly scoped (`20260829125956`). |
| **Bunny webhook** | HMAC + constant-time compare + optional IP allowlist + replay-guard unique fingerprint + post-transcode **playability verification** (`webhooks/bunny/route.ts:95-137`) — better than most production webhooks I audit. |
| **TUS resumable upload + ownership binding** | Server-minted guid bound to user BEFORE bytes move; publish rejects unbound guids (`create-upload/route.ts:118-133`); `findPreviousUploads()` resume (`usePublish.ts:76-79`). |
| **Admin security** | Gate ticket (HMAC, UA-bound, 404-cloak), TOTP + recovery codes, idle timeout clearing `sb-` cookies, per-request role re-check, audit log, promotion approval flow (`apps/admin/src/proxy.ts`) — genuinely strong. |
| **Auth hardening** | Login ladder 5/20/100, enumeration-safe reset, global session revocation on password change, device-change notifications, Turnstile opt-in, request-derived redirect origin fixing a real Supabase footgun (`actions.ts:44-54,199-224`). |
| **Graceful degradation of infra dependencies** | Redis down → cache bypass + memory rate-limit fallback (`redis.ts:96`, `rate-limit-store.ts:82-85`); Bunny webhook down → queue retries ×5 then marked; maintenance check fails closed to "disabled". |
| **Batched analytics** | Client batches (20/5s/100-cap), beacon on pagehide, single retry, fire-and-forget server that never blocks the beacon (`batch-events.ts`, `events/batch/route.ts:96-101`). |
| **Visibility hardening** | `video_visibility_ok()` propagated across ALL viewer-facing RPCs in one dedicated migration (`20260831060000`) — followers-only/private/deleted handled uniformly. |
| **IP derivation** | Rightmost-XFF trusted-proxy logic with validation, explicitly avoiding the spoofable leftmost (`rate-limit.ts:8-22`). |

---

# PART 4 — DATA FLOW ANALYSIS (END-TO-END TRACES)

Legend: → hop · ⟂ failure point · ⏱ async/background

**A. Sign up**: Client form → server action `signUpWithPassword` → Turnstile verify (if configured) → rate limit (3/h, 5/day per IP) → Supabase `auth.signUp` → `handle_new_user` trigger creates profile row → (email confirm) → session cookie → `/onboarding`. Referral: localStorage code → `claim_referral(p_ref_code)` on first session. ⟂ Turnstile API, Supabase Auth. Hops: 3–4. **Clean.**

**B. Login**: form → action → Turnstile → rate ladder (5/min+20/h+100/day) → `signInWithPassword` → lifecycle RPC (`get_my_account_status`) → lazy purge check → `update_my_login_meta` (device-change → security event + Notification ⏱ push) → layout revalidate. ⟂ **the lifecycle RPC adds a serialized round trip before the user is "in"** — acceptable, it gates deleted accounts. Hops: 5.

**C. Feed request (anon)**: GET `/feed` → proxy (rate 300/min → maintenance check ⏱ 30s-cached → markdown sniff) → server component `loadFeed` → `auth.getUser()` (anon) → Redis `feed:anon:*` (60s hit ≈ zero DB work) ⟂ Redis miss → `get_feed_videos` RPC (JSON agg over Video+User+CreatorProfile+Category+ProductLink+viewer flags) → format + sign URLs → HTML → client merges sessionStorage cache (fresh wins) → hydrate. Hops: 3 (warm) / 4 (miss). **Clean — this is the best-designed path in the app.**

**D. Feed pagination**: client scroll → `loadMore` → GET `/api/feed?cursor=ts|id` → (auth resolve) → RPC with `p_cursor_ts/id` composite → rows. **Anon pages ≥2 are uncached** (by design — long tail, low hit rate). PASS.

**E. Video playback**: hls.js fetches signed playlist → Bunny pull zone (referer-allowed) → segments. Watermark variant: `/api/videos/[id]/watermark` returns same URL + `watermark=1&handle=`. ⟂ Bunny edge. Hops: 2. **PASS** — P5 shape: processing fully decoupled from serving.

**F. Like**: tap → optimistic UI → POST `/api/videos/[id]/like` → dual rate limit (user 60/min + IP) → `toggle_like` RPC → [delete→insert Like] → trigger syncs Video.likeCount ⏱ → Notification INSERT ⏱ → push trigger ⏱ queue row + pg_net → Edge `send-push` → pref check → web-push → device. **The engagement→notification coupling chain is GF-02/GF-04.** View counts: view event queued client-side → batch → `increment_views_batch` (GF-01).

**G. Comment**: POST → rate 20/min → `add_comment` RPC (visibility + allowComments + private-account-follower gate — `20260829125956:131-147`) → insert → trigger → notification ⏱. **Clean; moderation text filter unknown (lib/moderation.ts exists — not read).**

**H. Save / I. Follow**: same toggle pattern; follow uses the module-scope reconciliation store so tab switches don't flicker (`follow-store.ts`) — good client-side statecraft.

**J. Share**: `/api/videos/[id]/share` → `increment share_count` RPC → 302/URL copy; share sheet native targets.

**K. Upload**: form → POST `create-upload` (auth, mime/size caps, 3 rate limits, 20/day DB count) → Bunny create + **ownership bind RPC** ⟂ → TUS PUT (resumable, retry ladder) → webhook fires on encode done ⟂ → (human/admin review per Phase-1 model) → POST `/api/videos` (multipart: caption/category/products JSON ≤3/audience/disclosure) → `publish_video` RPC → status PUBLISHED → feed appears. **Orphan hole: GF-06; idempotency hole: GF-21.**

**L. Video processing**: Bunny async transcode → webhook → HMAC verify → playability probe → `webhook_events` upsert (fingerprint replay-guard). **This path is exemplary** (PASS).

**N. Attach product**: publish payload embeds ≤3 ProductLinks (client-enforced; server stores as given — server-side ≤3 enforcement unverified, worth one test).

**O. Product click**: product dock → `/api/r/affiliate?to=` → `src/aff_ref` append → `affiliate_clicks` insert → 302 external. External merchants ⟂ are the dependency — nothing degrades, just attribution.

**P. Search**: input → (debounce) GET `/api/search` → rate 30/min+300/h → auth resolve → Redis per-viewer 60s → `search_all` RPC (ILIKE class) → tabs. Miss logging ⏱. **PASS now; GF-10 trigger documented.**

**Q. Trending/Discover**: page → `loadDiscover` → 3 parallel uncached RPCs (GF-05) → render. Products flatMap/dedup in JS (`loadTrending.ts:31-44`).

**R. Notification creation / S. Push delivery / T. Deep link**: covered in 2.11; deep-link allowlist in the Edge Function prevents open-redirect via notification payloads ✔ (`send-push/index.ts:30-38`).

**U. Account deletion**: settings → lifecycle RPC → `DELETION_PENDING` (grace) → restore screen on next login OR purge — **only on next login (GF-03)** or admin route.

**V. Restoration**: login attempt within grace → reactivate.

**W. Admin broadcast**: admin panel → service-role insert Notification rows → trigger → queue → Edge → web-push; `notification_events` analytics.

---

# PART 5 — SCALE MODEL & SCALING TRIGGERS

## 5.1 Stage analysis (read-heavy ≈ 100:1; each stage = ~10× users; concurrent ≈ 1–5% of MAU at peak)

| Stage | Feed reads/s peak | Write/s peak | Dominant loads | First bottleneck | Action |
|---|---|---|---|---|---|
| **CURRENT (<10K)** | <5 | <0.1 | Bunny egress; DB trivial | **None technical** — the product | Fix GF-01/03/08 (abuse+compliance), not scale |
| **10K** | ~20–50 | ~1 | anon feed absorbed by Redis; DB single-digit QPS | `interaction_events` insert volume & discover RPC (uncached GF-05a) | Apply GF-05(a) cache wrap; add events rollup cron (daily counts table) |
| **100K** | ~200–500 | ~5–20 | following-tab fan-in; trending sort over ~50K videos; notification fan-out on viral moments | **DB CPU from repeated top-N sorts + uncached discover; notification write amplification (GF-02/04)** | Windowed trending score; notification aggregation in queue processor; GF-09 RPC fold-in; pg_trgm if search p95 > 500ms |
| **1M** | ~2–5K | ~50–200 | hot keys expire-stampede across instances; engagement tables 10⁸–rows/yr | **Single-DB write path on Like/Notification; interaction_events size** | GF-22 partitioning; read path: Upstash hit-rate review → consider Supabase read replica for RPC reads; following-feed precompute per user (cron materialized table) IF following-tab p95 > 500ms |
| **10M** | ~20–50K | ~500–2K | feed personalization at scale; search relevance; analytics warehouse needs | **RPC read replicas saturating; ranking absence becomes product-urgent** | P8-style two-stage feed (candidate pool precomputed + light score); extract search to managed engine if trgm plateaued; CDC → warehouse |
| **50M+** | 100K+ | 5K+ | engagement write sharding pressure; multi-region latency (India-first) | **Single-region DB write ceiling** | Supabase multi-region read + write regionalization; engagement tables sharded by creator; full recsys service |
| **100M+** | TikTok-class | — | everything | — | P6/P8 full pipeline: candidate sourcing → ranking → mixing, priority push infra, per-platform transports |

**Bottleneck order (highest confidence)**: ① GF-05 discover/trending per-request cost (100K) → ② GF-02/04 notification fan-out coupling (100K–1M) → ③ engagement-table growth/partitioning (1M) → ④ read replica + precompute (1M–10M) → ⑤ sharding/multi-region (50M+). Video delivery is **never** the bottleneck — Bunny absorbs growth by design (P5); only bandwidth economics change.

## 5.2 Measurable triggers (not vibes)

| Upgrade | Trigger (measured in production) |
|---|---|
| Redis cache for discover/trending (GF-05a) | Do it now — it's free. Windowed trending (GF-05b) when the all-time top-10 hasn't changed in 30 days (staleness observable from data) |
| pg_trgm search index | search RPC p95 > 500ms over a rolling hour, or ProductLink+Video > 500K rows |
| Notification aggregation (GF-04) | any video sustaining >200 likes/sec, or push_delivery_queue pending backlog > 1,000 rows at a cron tick, or Edge Function p95 > 2s |
| Read replicas | Supabase primary CPU sustained > 70% at peak hour for 7 consecutive days, or cache-miss read p95 > 200ms, or connection saturation |
| Following-feed precompute | following-tab RPC p95 > 500ms for users with ≥ 200 follows (capture follows count in the RPC now — free telemetry) |
| interaction_events partitioning | table > 50M rows, or insert latency p99 > 50ms, or nightly rollup job exceeding its window |
| Extract search service | pg_trgm deployed AND search p95 still > 800ms at 1M+ rows |
| Bunny token auth (revocability, GF-07d) | first trust-and-safety takedown where referer protection is judged insufficient, or hotlinking bandwidth anomaly > 5% of egress |
| Sharding / multi-region | sustained DB write IOPS at the top Supabase compute tier for 14 days, or p95 API latency in the target geography > 800ms that replicas can't fix |

---

# PART 6 — FAILURE MODE MATRIX

| Failure | User impact | Detection | Containment | Fallback | Recovery | Data consistency |
|---|---|---|---|---|---|---|
| **Supabase down** | Total outage (auth+data+push) | Vercel alerts; health pages | Maintenance flag is env-only (AppSetting unreadable) → 503 via `MAINTENANCE_MODE` | None (GF-25, accepted) | Supabase regional recovery | Single source — consistent |
| **Redis (Upstash) down** | **None** — cache bypass + memory rate-limit fallback | `rate-limit-store.ts:83` logs; 2s timeouts | code falls through (`redis.ts:96`) | memory limiter per-instance | self-heals | TTL caches rebuild |
| **Bunny Stream CDN down** | No playback anywhere (single-CDN) | player errors, watermark route 5xx | none possible for media | thumbnails fail → gray tiles | Bunny SLA | media immutable — consistent |
| **Bunny webhook not delivered** | Videos stuck PENDING (silent) | admin uploads page; `webhook_events` gap | n/a | publish-time `getStreamVideo` status check exists in flow | re-fire from Bunny dashboard | **risk**: missed encode-failure → GF-06 companion: add stale-PENDING sweep |
| **Edge `send-push` fails** | Pushes delayed | queue `status/last_error` + push-health page | queue retries ×5 /2min, then `failed` (retained 7d) | in-app Notification row still there ✔ | cron redelivers within attempts | notification row = source of truth ✔ |
| **web-push 410 (stale subscription)** | that device silently unsubscribed | Edge last_error | P9 hygiene: verify Edge deletes rows on 410 (not read past line 80 — **recorded as unverified**) | other devices still registered | resubscribe flow exists | n/a |
| **Rate-limit store poisoning (attack)** | legit users on same IP throttled | security_events `rate_limit_blocked` + ALERT_WEBHOOK | per-IP keys contain blast radius | n/a | auto-expiring windows | n/a |
| **Retry storm on feed API** | amplified DB load | GF-13 (no per-RPC timeout makes this *worse*: requests hang then all retry) | proxy 300/min; Redis cache absorbs anon | single-flight guard | caches refill | read-only — safe |
| **Duplicate request (double-like/double-publish)** | none for likes (idempotent ✔); **double Bunny video on create-upload retry (GF-21)** | daily-cap counter partially | TUS dedup for bytes | session binding blocks ghost publish ✔ | manual | Like/Save safe by unique constraint ✔ |
| **Bad migration** | schema drift / dropped tables | `db:push` warning prompt (GF-15) | **manual discipline is the only guard today** | PITR restore (plan unverified) | migrations are ordered SQL ✔ | 44-file history is good; the tooling around it is the risk |
| **Traffic spike (viral)** | anon feed fine (Redis), logged-in feed hits DB per user | vitals (unwatched — GF-18) | proxy rate limit | end-card + skeletons | scale-with-Vercel automatic | consistent |
| **Malicious traffic** | 429s | security_events → webhook ✔ | layered per-route limits (GF-08 if memory store!) | Turnstile on auth | windows expire | n/a |
| **Vercel deploy bad** | instant rollback via Vercel | deploy logs | admin app is a separate project ✔ (blast-radius isolation) | previous deployment | atomic | stateless app ✔ |
| **Bunny delete fails (GF-07)** | removed content still playable via URL | `bunnyDeleted:false` (returned, not stored) | none today | admin retry (manual) | none automated | **DB⇄CDN drift — the real gap** |

---

# PART 7 — VIDEO ARCHITECTURE DEEP AUDIT (P5 mapping)

**Upload → processing → delivery, as built**: TUS resumable (creator trust feature, protected by AGENTS.md) → async Bunny transcode → verified webhook → HLS + referer-protected CDN → hls.js client. This is structurally the YouTube pattern (P5) at the correct scale: **you should NOT build transcoding, storage, or delivery yourself at any stage in this roadmap.** Bunny's model means the video plane scales to 100M users with zero Getnayi changes.

**Genuine issues found** (all listed above): orphan reaping (GF-06), delete reconciliation + revocability (GF-07), create-upload idempotency (GF-21). **Non-issues**: token-inertness (deliberate, documented, reversible via already-implemented directory signing), 2GB cap (generous for 60s commerce clips), watermark approach (CDN-param based, no server remux — correct cheapness).

**When current approach becomes insufficient**: only economics, not architecture — the moment hotlinking or takedown demands force token auth (trigger in 5.2). Everything else scales with Bunny's SLA.

---

# PART 8 — ARCHITECTURE DIAGRAMS

## A. Complete current architecture
```
                        ┌───────────────────── CLIENTS ─────────────────────┐
   PWA (Android Chrome)  Mobile Safari (iOS)  Tablet  Desktop  ── future: native
                        └──────────────┬────────────────────────────────────┘
                                       sw.js (push, offline)         VAPID
                                       ┌──▼──────────────────────────────────┐
                                       │ Vercel Edge/Node (Next.js 15)       │
        ┌──────────────┐   markdown    │  src/proxy.ts                      │
        │  AI crawlers │◄─rewrite──────┤  · CORS same-origin · 300/min RL   │
        └──────────────┘               │  · maintenance 503 · /feed 307    │
                                       └──┬───────────────┬──────────────────┘
            anon: Redis 60s + s-maxage   │ RPC reads     │ batched events
            authed: no-store + per-viewer│ (SECURITY     │ (beacon, 100/batch)
                                       │  DEFINER)      │
   ┌──────────────────┐          ┌──────▼────────┐ ┌─────▼──────────┐
   │ Upstash Redis    │ cache-   │ Supabase      │ │ interaction_   │
   │ (cache + RL,     │ aside +  │ Postgres 15+  │ │ events tables  │
   │  memory fallback)│single-   │ tables·RLS·  │ │ + viewCount    │
   └──────────────────┘ flight   │ triggers·cron │ │ triggers       │
                                       │        └────────────────┘
                          Notification INSERT ⇒ trigger
                          │  queue row + pg_net            ┌──────────────────┐
                          └───────────► push_delivery_ ──► │ Edge Function    │
                                       queue (cron retry) │ send-push (VAPID)│──► Web Push
                                                          └──────────────────┘
   ┌─────────────────────── MEDIA PLANE (Bunny) ───────────────────────────┐
   │ TUS upload (resumable) → Stream transcode → HLS pull zone (referer-    │
   │ protected) · Storage zone (avatars, Optimizer) · webhook → HMAC verify │
   └────────────────────────────────────────────────────────────────────────┘
   ┌──────────── ADMIN (separate Vercel project, own domain) ──────────────┐
   │ gate ticket → login → TOTP MFA → idle timeout → service-role routes   │
   │ audit log · security events · moderation · push-health · backup       │
   └────────────────────────────────────────────────────────────────────────┘
```

## B. Feed request (anonymous, warm cache = 3 hops)
```
GET /feed → proxy(RL+maint) → loadFeed → Redis GET feed:anon:… ──hit──► sign URLs → HTML
                                   └──────────miss──► get_feed_videos RPC (1 RT) → SET 60s
```

## C. Video upload & publishing
```
create-upload: auth+RL+20/day → Bunny create(guid) → create_upload_session(uid,guid)
   → TUS PUT [0,3,5,10,20,60s retries] → Bunny transcode ⏱
   → webhook: HMAC✓ IP✓ replay✓ duration>0 → webhook_events
creator → POST /api/videos (caption, ≤3 products, audience) → publish_video RPC → PUBLISHED
   ⚠ abandonment anywhere before publish ⇒ orphan (GF-06)
```

## D. Like (write path + fan-out)
```
POST /like → RL(user+IP) → toggle_like: DELETE→INSERT Like → trg: Video.likeCount++
   → Notification INSERT (⏠ same txn — GF-02) → trg: queue row + pg_net
   → Edge send-push → prefs map → web-push → device ─ tap ─► /video/{id}
```

## E. Notification lifecycle (durable handoff)
```
Row(Notification) = source of truth
  → queue(pending) → dispatch → sent/failed(last_error)
  → cron */2min: retry ≤5 → cleanup hourly: purge sent/failed >7d
  → notification_events (clicks, opens) → admin push-health
```

## F. Authentication
```
email/pw: action → Turnstile → RL ladder(5/20/100) → Supabase Auth → lifecycle gate
  (DELETION_PENDING→/account/pending · purgeIfDue · DEACTIVATED→reactivate)
  → device fingerprint RPC → new-device? → security event + Notification
Google: signInWithOAuth → /auth/callback?next → session cookie (httpOnly,lax,secure)
pw change ⇒ signOut({scope:"global"}) — all sessions die ✔
```

## G. Account deletion
```
request → status=DELETION_PENDING (grace) → [login within grace] → restore OR purge
                                   ⚠ no login ⇒ never purged (GF-03) — needs cron
admin hard-purge route ⇒ cascade incl. push_delivery_queue ✔
```

## H. Discover / trending (uncached today — GF-05)
```
GET /discover → loadDiscover → ∥ [ get_trending_data(30) · get_feed_videos(10) · Category counts ]
   get_trending: all PUBLISHED ORDER BY likeCount DESC (all-time) + per-video products subquery
```

## I. Admin operation (broadcast)
```
admin panel → service-role INSERT Notification(broadcast,destination)
 → same push pipeline (E) → Edge validates destination vs ALLOWED_ROUTES ✔ → push
```

## J. Future scaled architecture (1M+ stage — for orientation only)
```
anon reads: CDN+Redis shared pages ─┐
authed reads: read replica RPCs ────┼── Supabase primary (writes)
following feed: per-user precompute cron table (fan-out-on-write, queue-backed)
trending/discover: cron → Redis materialized set (Netflix P7 pattern)
search: pg_trgm → (only if needed) managed search
events: partitioned monthly → nightly rollups → warehouse (CDC later)
push: priority tiers in queue processor (P6)
```

---

# PART 9 — NOW / NEXT / LATER / NEVER

**NOW (do immediately — none are scale work; all are correctness/compliance/abuse)**
1. GF-03 purge cron (compliance hole)
2. GF-01 events validation + view caps (abuse hole)
3. GF-08 verify Upstash env is set in production (if unset, all rate limits are decorative)
4. GF-17 security-log eviction fix (one line)
5. GF-14 remove `prisma/dev.db` from git
6. GF-18a enable Vercel integration alerts (config-only)
7. GF-02 add the EXCEPTION guard around notification insert (one-line blast-radius cut)
8. GF-05a wrap discover/trending in `cachedJson` (reuses existing helper)

**NEXT (when the Part-5 triggers fire, or next natural touch of the file)**
GF-02 full after-commit decoupling · GF-04 notification aggregation · GF-05b windowed trending ·
GF-06 upload reaper (second Edge Function) · GF-07 delete reconciliation + `bunnyDeleted` persistence ·
GF-09 follows-in-RPC · GF-11/12 notification join+index · GF-13 RPC timeouts · GF-15 finish Prisma removal + guarded db tooling · GF-16 Edge URL to app_setting · GF-18b error rollup table · GF-19 correlation IDs · GF-20 maintenance circuit breaker · GF-21 create-upload idempotency key · P9: verify 410 subscription pruning in Edge.

**LATER (1M+ stage, trigger-gated)**
GF-22 partitioning + archival · following-feed precompute · read replicas · ranking/candidate pipeline (P8) · search extraction · token-auth switch (GF-07d/GF-24 dependency) · CDC/warehouse.

**NEVER UNLESS REQUIRED (explicit anti-overengineering list)**
Microservices (the two-app split is the correct maximum) · Kafka/Redpanda (Postgres queue + cron suffices to ~1M) · Kubernetes (Vercel+Supabase+Edge is the operating model) · GraphQL layer (RPC-per-surface is fine and safer) · custom CDN/multimedia processing (Bunny owns the video plane permanently) · event sourcing/CQRS (tables are already the source of truth with triggers — adding SAGA machinery is pure cost) · Redis pub/sub or distributed locks (GF-23 verdict) · multi-DB polyglot (Postgres does search via trgm first) · a service mesh, API gateway product (proxy.ts already IS the gateway — 184 lines, fully understood) · premature token-auth flip (breaks GF-24's cache assumptions for no current threat).

---

# PART 10 — FINAL AUDIT SCORECARD

| Axis | Status | Risk | Evidence (sample) | Priority |
|---|---|---|---|---|
| Architecture | 8.5/10 | LOW | correct managed-service composition; RPC boundary discipline | — |
| API | 8/10 | MED | layered RL, viewer-keyed caches; GF-01 batch amplification | HIGH |
| Database | 8/10 | MED | single-round-trip RPCs, trigger counters; GF-02/03/12 | HIGH |
| Feed | 8.5/10 | LOW | best path in app; anon cache + single-flight; following fan-in LATER | MED |
| Video/CDN | 8/10 | MED | P5-correct; orphan+reconciliation gaps GF-06/07 | MED |
| Caching | 9/10 | LOW | textbook keying + graceful bypass; only discover uncached | LOW |
| Search | 7/10 | LOW(today) | ILIKE fine under caps; trgm migration pre-planned | LOW |
| Discovery | 6/10 | **HIGH** | uncached full aggregation per request, all-time ranking | HIGH |
| Notifications | 7.5/10 | MED | durable queue + retry + prefs ✔; fan-out coupling + N+1 enrich | MED |
| Authentication | 9/10 | LOW | ladder, enumeration-safe, global revoke, Turnstile | — |
| Authorization | 9/10 | LOW | RLS + SECURITY DEFINER + visibility RPC sweep migration | — |
| Security | 8.5/10 | MED | admin stack excellent; GF-01/08/14 are the gaps | HIGH |
| Reliability | 7/10 | MED | degrades gracefully vs Redis/Bunny-webhook; Supabase SPOF accepted; no RPC timeouts | MED |
| Scalability | 7.5/10 | LOW | clear ladder + triggers defined (this doc §5.2) | — |
| Observability | 6/10 | **HIGH** | security events ✔ vitals stored ✔ but unwatched; no error tracking/tracing | HIGH |
| Deployment | 8/10 | LOW | two-project isolation, instant 307 rollback path | — |
| Data integrity | 8.5/10 | MED | idempotent toggles, replay-guarded webhook; dual-write delete (GF-07) | MED |
| Disaster recovery | 5/10 | **HIGH** | PITR plan unverified, no restore drills, db:push hazard (GF-15) | HIGH |
| Developer operations | 7/10 | MED | excellent AGENTS.md; dual-ORM drift + committed dev.db (GF-14/15) | MED |

---

# PART 11 — THE 20 THINGS I WOULD FIX FIRST IN GETNAYI

Ranked by (severity × probability × user impact × scale impact × security impact × cost-of-fixing-later):

1. **Verify Upstash Redis env in production** (GF-08) — every rate limit and cache silently depends on it; if unset, security posture is a facade. 2 minutes.
2. **Add the account-purge cron** (GF-03) — legal exposure that grows daily; the purge code already exists.
3. **Validate + cap view events in `/api/events/batch`** (GF-01) — the only unauthenticated write amplification vector.
4. **Wrap discover/trending in the existing `cachedJson`** (GF-05a) — highest DB-cost page, zero new code needed.
5. **EXCEPTION-guard the notification insert inside toggle RPCs** (GF-02 interim) — decouples likes from notification-infrastructure failure for one line of SQL.
6. **Persist `bunnyDeleted` + schedule delete reconciliation** (GF-07) — takedown completeness + storage cost.
7. **Enable Vercel alerts now; design the error rollup** (GF-18) — you currently learn of outages from users.
8. **Remove `prisma/dev.db` from git** (GF-14) — hygiene, 1 minute.
9. **Fix security-log map eviction** (GF-17) — the flood-suppressor currently self-resets.
10. **Reaper for abandoned upload sessions + Bunny objects** (GF-06) — billing leak that compounds with growth.
11. **Idempotency key on `create-upload`** (GF-21) — double-minted videos on flaky networks.
12. **Move Edge Function URL into `app_setting`** (GF-16) — survives the next region migration they already once performed.
13. **Maintenance-check circuit breaker** (GF-20) — stops Supabase latency from taxing every API request.
14. **Finish Prisma runtime removal + guard `db:push`** (GF-15) — removes the one command that can drop live tables.
15. **Composite index + join rewrite for notification feed** (GF-11/12) — cheap now, annoying at 100K users.
16. **Fold follows into `get_feed_videos` with a cap** (GF-09) — kills the 5,000-ID array failure mode.
17. **Per-RPC query timeouts on anonymous read paths** (GF-13) — the retry-storm amplifier.
18. **Correlation IDs** (GF-19) — makes every future incident debuggable.
19. **Verify/plan DR: PITR status, restore drill, RTO note in AGENTS.md** (GF-25/§10) — the only axis scored 5 with zero code fix.
20. **Add follows-count + RPC-duration capture to feed responses (telemetry only)** — the Part-5 triggers are only measurable if the counters exist; this unlocks every future scaling decision.

# PART 12 — THINGS I WOULD NOT TOUCH YET (MANDATORY ANTI-WORK LIST)

- **Do NOT add Kafka, RabbitMQ, or QStash.** The Postgres queue with cron retry is the correct queue at this scale; replacing it adds failure modes to solve a problem that does not exist.
- **Do NOT split into microservices or extract a "feed service".** Every read is already a single-round-trip RPC — extraction would add network hops to save nothing.
- **Do NOT add read replicas, sharding, or multi-region today.** No metric in Part 5.2 is near any trigger.
- **Do NOT build recommendation ML / ranking.** Chronological + category is the honest Phase-1 feed; Twitter's 48M-parameter ranker (P8) is a 10M-user product decision.
- **Do NOT flip Bunny to token auth.** Referer protection is verified working (2026-08-09); tokens are already minted so the flip is cheap WHEN a trigger fires — but flipping now invalidates the sessionStorage cache assumptions (GF-24) for zero current gain.
- **Do NOT cache logged-in feed/notifications/drafts.** The viewer-key discipline in this codebase is its best architectural property; "cache more" would poison it.
- **Do NOT replace Prisma schema with a giant merge of migration tables**, and do not run `db:push` against production, ever.
- **Do NOT add Redis distributed locks / rate-limit "hardening" beyond the env check** — GF-23's per-instance single-flight is the right amount of engineering.
- **Do NOT "fix" the inert signed tokens, the lazy maintenance cache, or the in-memory security-log dedup beyond the one-line eviction** — each is a documented, bounded tradeoff.
- **Do NOT add a dedicated notification service, search cluster, or analytics pipeline** before their Part-5 triggers fire; the pg_cron + Postgres foundation carries Getnayi to seven figures.

---

*End of audit. Method note: findings cite `file:line` from the working tree as of 2026-09-04; migration
citations reference `supabase/migrations/<name>.sql`. Nothing was modified. Implementation requires
explicit instruction per rule #23.*

---

# ADDENDUM — 2026-09-05 FIX EXECUTION (evidence-backed corrections to the above)

## A1. GF-03 was already fixed — finding WITHDRAWN (my error)
Live `cron.job` shows `account-purge-worker` (`0 * * * *`) calling
`public.purge_expired_accounts()` — created by `20260831040000:374`, a migration I had
listed but not read before writing GF-03. The purge runs hourly with batching, per-account
error isolation, audit logging, and a tier-2 media-cleanup queue. My earlier "no pg_cron job
exists" claim came from an incomplete grep. No new purge cron was added (a redundant one was
authored, then deleted unapplied). Lesson recorded: verify `cron.job` live before claiming a
missing scheduler.

## A2. Out-of-band drift found live (no migration files — process gap)
- `cleanup_interaction_events_90d` + `refresh_trending_snapshot` crons exist with no repo file.
- Live `create_upload_session` (daily cap, 24h cleanup, `expiresAt`) is newer than
  `docs/security/db_security_upload_session_binding.sql`.
- Live `toggle_like/follow/add_comment` already wrote `data` payloads (actorId/videoId) —
  newer than every repo migration; this activated push deep-linking and the GF-04 collapse path.
- Live `dispatch_push_on_notification` differs from `202608300001` (hardcoded URL, extra
  `status='pending'` guard that was preserved in the rewrite).
- Live indexes already cover GF-10/GF-12 (`idx_video_title_trgm`, `idx_video_desc_trgm`,
  `Notification_userId_createdAt_idx`, `idx_notification_unread`).
Recommendation: adopt a repo-first rule — every prod SQL change lands as a migration file
before (or with) the apply.

## A3. `202609050002_audit_fixes.sql` neutralized before apply
An earlier uncommitted batch contained broken dollar-quoting (`AS $`, `$unction$` — verified
byte-level), a purge cron referencing nonexistent `User.deletionExpiresAt`, and a placeholder
secret. It was never applied live (verified: none of its objects existed). Rewritten to a
pointer file; its salvageable intents were re-implemented from live-verified definitions.

## A4. GF-23 (new): `REVOKE ... FROM PUBLIC` is a no-op here
`pg_default_acl` grants EXECUTE on new public functions to anon+authenticated explicitly, so
the repo's common revoke pattern never restricted them (explains 150+ pre-existing advisor
WARNs). Fixed with explicit per-role revokes (`20260905101100`); verified via
`has_function_privilege`. Older migrations keep the inert pattern — do not copy it.

## A5. What was applied live on 2026-09-05 (all verified post-apply)
GF-02 guards · GF-09 follows-in-RPC · GF-06 expiry+cron · GF-07 bunny tracking ·
GF-21 idempotency (2-arg overload, daily cap preserved) · GF-16 edge URL setting ·
GF-04 LIKE collapse · GF-11 JOIN rewrite · GF-18b platform_events ·
GF-22 archive fn (unscheduled) · GF-23 grants + archive PK · pointer-file record.
Code: events validation+caps (F1), discover anon-cache (F4), timeouts (F16), req IDs (F17),
maintenance breaker was already present, store-backend log (F8), Prisma removal (2 sites),
>3-products 400, UPSTASH docs in `.env.example`, dev.db removal + `.gitignore`.
Gates: typecheck clean · lint 0 errors · vitals 162/163 (1 pre-existing failure in untouched
`states.test.tsx`) · advisors 0 error/critical.
