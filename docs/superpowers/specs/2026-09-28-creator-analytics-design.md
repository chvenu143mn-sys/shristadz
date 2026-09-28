# Creator Analytics Expansion — Design Spec

- Date: 2026-09-28
- Status: Approved in chat ("go", 2026-09-28). Review gate skipped per standing user instruction: no intermediate checkpoints, one final summary where rework is called.
- Scope owner request: "add all those and wire to backend, implement properly, everything I suggested" — subscribers must never feel scammed. Honest real data only; no fabricated metrics.

## 1. Goal

A paid-creator analytics suite covering the full journey **Reach → Watch → Engagement → Product intent → Outbound action**, answering the four questions: did people see it, did they care, did it drive product interest, which content to make more of.

## 2. Data foundations (inventory-verified)

### 2.1 Already tracked — surface it (no new tracking)
- `interaction_events`: `view, like, save, share, comment, follow, product_open, store_click, referral_visit` with `meta.source` (feed/search/watch/profile/discover/home/…) and `meta.channel` for shares.
- `watch_progress(video_id, viewer_id, pct)` — max percent per viewer/video.
- `Follow` table with timestamps; `Video` counters; share-channel attribution (`?src=` → `referral_visit`).
- RPCs: `get_creator_analytics(p_days)` (1–90 clamp), `get_video_analytics(p_video_id)` (retention curve, per-product store clicks).
- Beacon `POST /api/events/batch` with IP throttles and source stamping.

### 2.2 Gaps — new tracking
| Metric | Mechanism |
|---|---|
| Watch time (seconds) | Player heartbeat: `progress` event every ~10s while a video is the active playing slide, carrying incremental seconds (`meta.sec`, delta) + `meta.dur`. New column `watch_progress.seconds_watched` accumulates delta, server-clamped per event (≤15s) and rate-limited like views. Existing deactivate-progress keeps `pct` behavior (max-pct upsert unchanged). |
| Profile visits | New event type `profile_visit`, `target_id` = profile user id, fired once per session per profile from the profile route. Requires: `KNOWN_TYPES`, RPC allowlist, table CHECK constraint. |
| Product impressions | New event type `product_impression` (`video_id` + `meta.productId`), fired when the product dock/sheet is actually visible; 1 per product per video per session client-side + server throttle (mirror `product_open` rules). |
| Watch-page views | `/video/[id]` emits a `view` event once per session per video (existing server throttles apply). |
| Outbound clicks | DB trigger on `interaction_events` INSERT of `store_click` → increment `ProductLink."clickCount"` (single source of truth; the dead `record_product_click` RPC stays untouched). |

### 2.3 Explicit exclusions (per approved design)
Purchase/revenue/conversion metrics, demographics, AI-written insights, XLSX, scheduled email reports, visible fraud tooling, ranges > 90 days, search-query themes. Returning-vs-new viewers and per-category breakdowns ARE included (honestly computable from existing rows).

## 3. Backend

### 3.1 Migrations (hand-authored in `supabase/migrations/`, applied via Supabase MCP/SQL editor, shown before applying)
1. `2026-09-28-0006_analytics_tracking.sql`
   - `ALTER TABLE watch_progress ADD COLUMN seconds_watched bigint NOT NULL DEFAULT 0`
   - Extend CHECK on `interaction_events.event_type` with `profile_visit`, `product_impression`
   - Indexes: `(target_id)` where event_type profile_visit; `(video_id, created_at)` composite if missing; `product_impression` by video.
   - Trigger: `store_click` → `ProductLink."clickCount" + 1` (and catalog `Product."clickCount"` to match RPC behavior).
   - RPC `record_events_batch`: allowlist + accumulate-seconds branch for `progress` meta; throttle `profile_visit`/`product_impression` server-side in the route.
2. `2026-09-28-0007_creator_analytics_v2.sql`
   - `get_creator_analytics(p_days)` v2 (same signature, superseding body): adds for the window AND the preceding window (all KPIs get deltas):
     `watchSec`, `avgWatchSec`, `completionPct` (viewers with pct ≥ 90 / viewers with pct), `engagements` + `engagementRate`, `follows`, `profileVisits`, `productImpressions`, `productCtr` (product clicks / product impressions), `websiteClicks` (= store_click), `videosPublished`, `newVsReturning` viewers (first-ever event on creator's videos in-window vs prior), `daily` multi-series (views, watchSec, engagements, saves, shares, productClicks, websiteClicks, follows), `sources`, `shareChannels`, `top` (extended per-video metrics incl. product CTR + vs-creator-average fields), `categories` (grouped by video category — verify actual `Video` category column during implementation), `funnel` (views → engagements → product interactions → website clicks with step rates), `insights` (deterministic derived observations, see 3.3), `freshness` (max(created_at)).
   - `get_video_analytics(p_video_id)` v2: adds `watchSec`, `avgWatchSec`, `followsGained`, `profileVisits` (attributed via `meta`/target where available), `sources`, `shareChannels`, `productImpressions`, `funnel`, `vsAverage` (this video vs creator's mean for views, save rate, product CTR).
   - All queries scoped `auth.uid()` owns the videos; `stable`; anonymous-safe (null viewer handling documented).
   - Privacy thresholds: audience breakdowns (sources/categories) return only aggregates with ≥ 5 events; otherwise grouped as "Other".

### 3.2 API routes
- `GET /api/creator/analytics` — accept `days` ∈ {1,7,14,28,30,60,90} (extend whitelist; RPC already clamps 1–90) and optional `metric` unused (payload carries full daily series; chart switching is client-side). Paywall `canViewAnalytics` unchanged. `no-store`.
- `GET /api/creator/analytics/export` — session + same paywall; CSV of the requested window (daily series + totals + top videos); `Content-Disposition: attachment`.
- `GET /api/creator/videos/[id]/analytics` — pass-through of v2 RPC (response grows).
- Event route `/api/events/batch` — register `profile_visit`, `product_impression` (validation, throttles: profile_visit 1/min/profile/IP; product_impression joins product_open budget).

### 3.3 Insight rules (deterministic, from real aggregates)
1. Latest video saves vs creator's average saves → "2.4× more/less than your average" (threshold ±30%).
2. Product clicks this window vs previous → % change sentence.
3. Completion rate change vs previous window (threshold ±10 points).
4. Best-performing category by product CTR (only if ≥ 2 categories with ≥ 10 impressions).
Each insight renders only when computable; never generic filler.

## 4. Frontend (`/creator/workspace` — Analytics tab becomes the full dashboard)

Sections, in order (all `wk-*` classes in the existing `workspace.css`; extend, don't fork):
1. **Header** — title, date-range control (Today / 7 / 28 / 30 / 90 days / This month / Last month), freshness label ("Updated X ago" from `freshness`), CSV export button.
2. **Overview KPI grid** — the 15 approved metrics with **value + delta vs previous period** (arrow + %, semantic colors): views, unique viewers, watch time, avg watch time, completion, engagements, engagement rate, product clicks, product CTR, website clicks, follows gained, profile visits, videos published, quota used, quota remaining. Views' delta stays honest; all others get real deltas from v2 RPC.
3. **Performance chart** — HTML/CSS bar chart, switchable series (views, watch time, engagement, saves, shares, product clicks, website clicks, follows), gridlines, native title tooltips, click-a-point detail (day's full stat list), summary strip (total / per day / best day).
4. **Funnel** — views → engagements → product interactions → website clicks with step conversion percentages.
5. **Engagement row** — likes, comments, saves, shares + rates (like/comment/save/share rate over views).
6. **Products** — ranked table: product, videos featuring, views, impressions, clicks, CTR, website clicks; honest empty state when no products attached.
7. **Discovery** — traffic sources bar list + share-channel list (threshold-gated).
8. **Retention & top videos** — creator-level completion; top videos ranked with a metric switcher (views, watch time, completion, saves, product CTR, website clicks) — each row links to its per-video drilldown.
9. **Audience** — new vs returning viewers split, followers gained, profile visits→follow mini-funnel (profile visits → follows rate).
10. **Account health** — plan, quota used/remaining, reset date, "Manage plan" link to `/settings/billing`.
11. **Insights strip** — only rules that computed.
12. **Definitions panel** — expandable: every metric's counting rule (view = live feed slide 60%-visible or watch-page load, once per session; unique viewer = signed-in distinct viewer, anonymous excluded; watch time = summed heartbeats; completion = reached 90%; product click = outbound store click…). "Data starts from 2026-09-XX; earlier history unavailable" notice.

**Per-video drilldown** — upgrade the existing `/settings/media/[id]/analytics` page (`VideoAnalyticsView`) with: sources, share channels, funnel, watch time, impressions, vs-creator-average block, timeline not included (see exclusions: needs hourly rollups — future).

**States**: skeleton, error (with retry), empty-per-section honest copy ("No product impressions yet — they're counted when viewers see your product dock, starting from <ship date>"). Gated (non-entitled) state links to billing.

## 5. Error handling & performance
- Every RPC `stable`, window-clamped, `LIMIT`ed; payload ≤ ~40KB at 90 days (daily series 90 × 8 numbers).
- API rate limit 60/min (existing pattern); export 10/min.
- Heartbeat client throttle (10s), queue flush via existing beacon (`keepalive`, pagehide flush).
- Any RPC/DB error → route returns typed error → UI error state with retry; never partial-fake data.

## 6. Testing & gates
- Unit: event validation (new types), insight rules, CSV serialization (vitest pattern from `src/lib/push-prompt.test.ts` / `subscription-alerts.test.ts`).
- E2E: drive beacon with test events (existing `e2e-*.mjs` scripts pattern) → assert v2 RPC/API returns watch seconds, profile visits, funnel, insights.
- Migration applied via MCP, verified with SELECTs.
- Full gate before sign-off: `typecheck`, `lint`, `verify:css`, `verify:tokens`, `verify:illustrations`, `test:visual` (zero baseline updates), `npm run build` in temp copy. Also covers the pre-existing uncommitted billing redesign QA.

## 7. Delivery rules
- UI-only constraint is LIFTED for this feature (user-approved).
- No commits until explicit user instruction; migrations shown before applying; test-mode awareness for any mutating action; secrets never in git.
- One final summary: what shipped, taste calls, data caveats, needed permissions, pending items (Resend key, commits, websearch outage from prior task).
