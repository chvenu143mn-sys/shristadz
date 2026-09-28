# Creator Analytics Expansion — Implementation Plan

- Spec: `docs/superpowers/specs/2026-09-28-creator-analytics-design.md` (approved)
- Execution method: **Native** (implement in this session). Not offered as a choice — standing user instruction: no intermediate checkpoints, one final summary where rework is called.
- Commits: NONE until the user explicitly instructs. Migrations are **shown in chat, then applied** (standing rule: show every mutating command).
- Completion gate (mandatory): `npm run typecheck` + `npm run lint` + `npm run verify:css` + `npm run verify:tokens` + `npm run verify:illustrations` + `npm run test` (vitest) + `npm run test:visual` (ZERO snapshot updates, run with :3000 dev server STOPPED) + `npm run build` in temp copy `C:\Users\venug\AppData\Local\Temp\opencode\buildcheck`.

## Key facts established by source reading (trust these; re-verify only if code drifted)

- Beacon pipeline: client (`sendFeedEvents` in `src/features/feednext/interactions.ts` 5s queue, `enqueueEvent` in `src/lib/batch-events.ts` flush-on-hide) → `POST /api/events/batch` → `sanitizeEvents` (`KNOWN_TYPES`) → `capViewProgress(10)` (counts `view`+`progress` per batch) → `filterThrottledViews` (5/min/IP/video) → `filterThrottledProductEvents` (10/min/IP/product for `product_open`+`store_click`) → `sourceFromReferer` stamps `meta.source` → `toRpcEvents` → RPC `record_events_batch`.
- `toRpcEvents` mapping: `view|progress|like|save|share|comment` → `videoId`; `product_open|store_click` → `videoId` + `productLinkId` (from `meta.productId`); everything else → `targetId`.
- `record_events_batch` (migration `202608230001`, lines 99–161): allowlist `'view','like','save','share','comment','follow','product_open','store_click','referral_visit','progress'`; `progress` → upserts `watch_progress(video_id,viewer_id)` with `pct = greatest(old, excluded)` ONLY (no event row); all other types → raw insert into `interaction_events` with `meta` passed through. `auth.uid()` null ⇒ progress skipped, view rows stored with `viewer_id NULL`.
- `watch_progress`: PK `(video_id, viewer_id)`, columns `pct 0..100`, `updated_at`. NO seconds column yet.
- `interaction_events` inline CHECK allows: `view,like,save,share,comment,follow,product_open,store_click,referral_visit` (NOT `progress`, NOT the new types). Indexes: (video_id,created_at), (product_link_id,created_at), (event_type,created_at), (viewer_id,created_at), (ref_code,created_at). RLS deny-all; only security-definer RPCs write.
- Feed emission: `useFeedRuntime.ts:197-200` sends ONE `view` per video per session (`viewedRef`). `VideoSurface.tsx` sends `progress {pct}` ONLY on deactivate (line 62-72); `timeupdate` handler at 183-186 tracks `pctRef`. No 10s heartbeat exists. `VideoSlide.tsx:107-117` renders `ProductDock` when `hasProduct && geometry.dockBottom !== null`; `VideoSlide` HAS an `active` prop (see `areSlidePropsEqual`).
- Watch page `/video/[id]`: `VideoPlayerClient/index.tsx` sends NO view/progress events today. `handleVideoProgress(time, duration)` (line 153) is called on timeupdate by `PlayerSurface` — piggyback there.
- Profile: public creator profile = `/u/[username]/ProfileClient.tsx`; `user` state (`Creator | null | undefined`), `isOwn` from `useFollow(user?.id)` (line 33); profile data loads in effect lines 35-61. No visit beacon exists.
- Product UIs: mobile/tablet `ProductDock.tsx` (paged cards, `products` from `video.products`); desktop rail `FeedDesktopSide.tsx` (single `video` prop = active video, `page` state, `primary` product; `store_click` sent line 49 via `sendFeedEvents`).
- `Video.categoryId` → `Category` (name/slug). `Video.createdAt`, `deletedAt`, `status`, `creatorId` exist.
- Follows: `sendFeedEvents([{type:'follow', targetId: creator.id, meta:{following}}])` — NO videoId meta, `video_id` column NULL for follow rows ⇒ follow/profile_visit rows are EXCLUDED by the existing `join Video on id = video_id` analytics query. New RPC must scope them via `target_id = v_uid`.
- Creator RPC `get_creator_analytics(p_days)` (migration `2026-09-28-0005`): returns `{days, totals, prevViews, daily(IST day via +5h30m), top5, sources}` — window `now - p_days` (rolling), prev window `2*p_days` before. `revoke ... integer` + grant `authenticated, service_role`.
- Video RPC latest body = `202609200002_remove_creator_earnings.sql` (`get_video_analytics(p_video_id)`, all-time, returns video/counts/retention/products-with-clicks). Per-video drilldown UI = `src/features/analytics/VideoAnalyticsView.tsx` (route `src/app/(main)/settings/media/[id]/analytics` — re-read at T18 for exact wiring).
- `record_product_click(p_product_id)` EXISTS (`20260831070000`, increments `ProductLink.clickCount` + catalog `Product.clickCount`) but is never called from the app — the dead counter. Decision: DB trigger on `store_click` INSERT calls it (single source of truth, no extra route round-trip).
- Analytics API `src/app/api/creator/analytics/route.ts`: session + `canViewAnalytics` (paid) + `ALLOWED_RANGES = {7,30,90}` + `supabase.rpc('get_creator_analytics', {p_days})`, responds `{analytics}` `no-store`, 60/min/IP.
- Workspace: `page.tsx` (server) passes `quota {used,limit,remaining}`, `subscription {plan,status}`, `entitlements` to `CreatorWorkspaceClient`; `<WorkspaceAnalytics />` at line 230 (currently NO props). Analytics component `WorkspaceAnalytics.tsx`: `AnalyticsData` type lines 17-33, `RANGES=[7,30,90]`, `load()` fetch lines 74-85, sections: KPI band (Views/Unique/Likes/Saves), engagement row (Shares/Comments/Product opens/Store clicks), daily chart (IST fill lines 91-101, bars 242-275), top videos, sources. Classes `wk-*` live in `workspace.css` (untracked file — `verify:tokens` does NOT scan it; keep `var(--...)` discipline manually).
- Tests: vitest (`npm test` = `vitest run`), colocated `*.test.ts` patterns exist: `src/lib/events-validate.test.ts` (has `guid()` helper, throttle fakes), `src/app/api/creator/videos/[id]/analytics/route.test.ts`, `src/lib/subscription-alerts.test.ts`.
- `rg` is NOT on PATH — use the harness `grep`/`glob` tools or PowerShell `Select-String`.

## File structure (ownership map)

**New files**
- `supabase/migrations/2026-09-28-0006_analytics_tracking.sql` — watch seconds ledger, new event types, indexes, `record_events_batch` v2, store_click trigger
- `supabase/migrations/2026-09-28-0007_creator_analytics_v2.sql` — `get_creator_analytics` v2 (3-arg) + `get_video_analytics` v2
- `src/lib/analytics/derive.ts` — pure derived metrics (rates, funnel, deltas) + tests
- `src/lib/analytics/insights.ts` — deterministic insight rules + tests
- `src/lib/analytics/csv.ts` — CSV serialization + tests
- `src/lib/analytics/threshold.ts` — rare-group aggregation (`<5 → Other`) + tests

**Modified files**
- `src/lib/events-validate.ts` (+ `.test.ts`) — types, throttles, RPC mapping
- `src/app/api/events/batch/route.ts` — wire new throttles, type union
- `src/features/feednext/interactions.ts` — `FeedEventType` union + follow `meta.videoId`
- `src/features/feednext/components/VideoSurface.tsx` — 10s heartbeat + seconds accounting
- `src/features/feednext/components/ProductDock.tsx` + `VideoSlide.tsx` — impressions (active-gated)
- `src/features/feednext/components/FeedDesktopSide.tsx` — impressions
- `src/app/(main)/video/[id]/VideoPlayerClient/index.tsx` — view + heartbeat
- `src/app/(main)/u/[username]/ProfileClient.tsx` — profile_visit
- `src/app/api/creator/analytics/route.ts` — range param + derive pipeline
- `src/app/api/creator/analytics/export/route.ts` (NEW) — CSV download
- `src/app/(main)/creator/workspace/WorkspaceAnalytics.tsx` — full dashboard
- `src/app/(main)/creator/workspace/CreatorWorkspaceClient.tsx` — pass quota/subscription props
- `src/app/(main)/creator/workspace/workspace.css` — additive `wk-*` styles
- `src/features/analytics/VideoAnalyticsView.tsx` — drilldown extension

---

## Milestone 1 — Tracking foundations (client + validation)

### T1. Event types + throttles in the beacon validator (test-first)

**Files:** `src/lib/events-validate.ts`, `src/lib/events-validate.test.ts`, `src/app/api/events/batch/route.ts`

1. Write failing tests first (append to `events-validate.test.ts`; reuse its `guid()` helper):
   - `sanitizeEvents` keeps `{type:"profile_visit", targetId: guid, at:1}` and `{type:"product_impression", targetId: videoGuid, meta:{productId: guid}, at:1}`; still drops unknown types.
   - `toRpcEvents` maps `product_impression` like `product_open` (→ `{videoId, productLinkId}`) and `profile_visit` like default (→ `{targetId}`).
   - `filterThrottledProfileVisits`: drops events without a GUID `targetId`; passes first N per (ip,target) using an in-memory fake `consume` (mirror how existing throttle tests inject `consume`).
   - `filterThrottledImpressions`: requires `meta.productId`; separate budget key `events:impression:${ip}:${productId}` (fake consume counts calls; assert it never uses `events:product:` keys).
2. Implement in `events-validate.ts`:
```ts
export type BatchEventType =
  | "view" | "like" | "save" | "share" | "comment" | "follow" | "progress"
  | "product_open" | "store_click" | "weekly_click" | "landing_view"
  | "profile_visit" | "product_impression";

const KNOWN_TYPES: ReadonlySet<string> = new Set([
  "view","like","save","share","comment","follow","progress",
  "product_open","store_click","weekly_click","landing_view",
  "profile_visit","product_impression",
]);
```
   - `toRpcEvents`: change the `case "product_open": case "store_click":` line to `case "product_open": case "store_click": case "product_impression":` (same comment/body — targetId is the video, product rides in `meta.productId`).
   - Add throttles (same `ThrottleConsume` injection pattern as `filterThrottledProductEvents`):
```ts
async function defaultProfileConsume(key: string): Promise<{ ok: boolean }> {
  return rateLimit({ key, limit: 4, windowMs: 60_000 });
}
/** profile_visit: unique-ish. GUID targetId required; 4/min/IP/profile. */
export async function filterThrottledProfileVisits(
  events: BatchEvent[], ip: string,
  consume: ThrottleConsume = defaultProfileConsume
): Promise<{ kept: BatchEvent[]; droppedThrottled: number }> {
  const kept: BatchEvent[] = []; let droppedThrottled = 0;
  const decided = new Map<string, boolean>();
  for (const event of events) {
    if (event.type !== "profile_visit") { kept.push(event); continue; }
    if (!isValidGuid(event.targetId)) { droppedThrottled += 1; continue; }
    let allowed = decided.get(event.targetId);
    if (allowed === undefined) {
      const r = await consume(`events:profile:${ip}:${event.targetId}`);
      allowed = r.ok; decided.set(event.targetId, allowed);
    }
    if (allowed) kept.push(event); else droppedThrottled += 1;
  }
  return { kept, droppedThrottled };
}

async function defaultImpressionConsume(key: string): Promise<{ ok: boolean }> {
  return rateLimit({ key, limit: 30, windowMs: 60_000 });
}
/** product_impression: NOT money-relevant — own 30/min/IP/product budget so
 *  impressions can never starve the product_open/store_click budget. */
export async function filterThrottledImpressions(
  events: BatchEvent[], ip: string,
  consume: ThrottleConsume = defaultImpressionConsume
): Promise<{ kept: BatchEvent[]; droppedThrottled: number }> {
  // same body as filterThrottledProductEvents but:
  //   - matches only event.type === "product_impression"
  //   - key: `events:impression:${ip}:${productId}`
  //   - drops when meta.productId missing
}
```
3. Wire the route (`src/app/api/events/batch/route.ts`): extend local `InteractionEvent["type"]` union with `| "profile_visit" | "product_impression"`; import the two new filters; after `filterThrottledProductEvents`:
```ts
const { kept: profileChecked } = await filterThrottledProfileVisits(finalEvents, ip);
if (profileChecked.length === 0) return new NextResponse(null, { status: 204 });
const { kept: final2 } = await filterThrottledImpressions(profileChecked, ip);
if (final2.length === 0) return new NextResponse(null, { status: 204 });
```
   and rename downstream uses `finalEvents` → `final2` (`viewIds`, `sourced`, `rpcEvents`).
4. **Test:** `npm test` (whole suite), then `npm run typecheck`.

### T2. Feed heartbeats — watch seconds (VideoSurface) + follow videoId

**Files:** `src/features/feednext/components/VideoSurface.tsx`, `src/features/feednext/interactions.ts`

1. `interactions.ts`: extend `FeedEventType` union with `| "profile_visit" | "product_impression"`. In `toggleFollow`, change:
```ts
sendFeedEvents([{ type: "follow", targetId: creator.id, meta: { following: next, videoId: video.id } }]);
```
   In `shareVideo`, record the honest channel (feeds the "Shared via" list): replace `sendFeedEvents([{ type: "share", targetId: video.id }]);` with:
```ts
sendFeedEvents([{ type: "share", targetId: video.id, meta: { channel: share ? "device" : "copy" } }]);
```
   (place after the `share` variable is resolved — i.e. move the send below the `const share = ...` line; rest of shareVideo unchanged).
2. `VideoSurface.tsx` — seconds accounting + 10s heartbeat:
   - Add refs next to `pctRef`: `const secAccRef = useRef(0); const lastTRef = useRef(0);`
   - In the `active` effect (line 53-73): on activation branch also reset `secAccRef.current = 0; lastTRef.current = 0;`. Replace the deactivate send block with:
```ts
} else {
  startedRef.current = false;
  const sec = Math.round(secAccRef.current);
  if ((!progressSentRef.current && pctRef.current > 0.02) || sec >= 1) {
    progressSentRef.current = true;
    secAccRef.current = 0;
    sendFeedEvents([
      {
        type: "progress",
        targetId: videoId,
        meta: {
          pct: Math.round(pctRef.current * 100),
          ...(sec >= 1 ? { sec, dur: currentDur(videoRef.current) } : {}),
        },
      },
    ]);
  }
}
```
   - Add a module-local helper near the top:
```ts
function currentDur(v: HTMLVideoElement | null): number | undefined {
  return v && Number.isFinite(v.duration) && v.duration > 0 ? Math.round(v.duration) : undefined;
}
```
   - Replace `onTimeUpdate` (lines 183-186) with seconds accumulation:
```ts
const onTimeUpdate = () => {
  const t = video.currentTime;
  if (video.duration > 0) pctRef.current = t / video.duration;
  const d = t - lastTRef.current;
  // timeupdate fires ~4Hz; delta > 6s means a stall/seek/loop — don't credit it.
  if (!video.paused && d > 0 && d <= 6) secAccRef.current += d;
  lastTRef.current = t; // loop reset: currentTime drops to 0, next delta starts fresh
};
```
   - Add heartbeat effect (after the active effect):
```ts
useEffect(() => {
  if (!active) return;
  const id = setInterval(() => {
    if (secAccRef.current < 2) return;
    const sec = Math.round(secAccRef.current);
    secAccRef.current = 0;
    sendFeedEvents([
      {
        type: "progress",
        targetId: videoId,
        meta: { pct: Math.round(pctRef.current * 100), sec, dur: currentDur(videoRef.current) },
      },
    ]);
  }, 10_000);
  return () => clearInterval(id);
}, [active, videoId]);
```
   - Notes: server clamps `sec ≤ 15` per event; heartbeat cadence 10s ⇒ honest. `capViewProgress(10)` already caps progress+view per batch (heartbeats are one per 10s — never near the cap). `sendFeedEvents` pagehide flush already exists.
3. **Test:** `npm run typecheck` + `npm test`. Browser smoke later (T6).

### T3. Watch page view + heartbeat (`/video/[id]`)

**File:** `src/app/(main)/video/[id]/VideoPlayerClient/index.tsx`

1. Imports: `import { enqueueEvent } from "@/lib/batch-events";`
2. Add refs: `viewSentRef`, `secAccRef`, `lastTRef`, `lastDurRef`, `progressRef`.
3. View emission (once per session per video) — insert as a new effect after `retryVideo`:
```ts
useEffect(() => {
  if (viewSentRef.current) return;
  viewSentRef.current = true;
  try {
    const key = `getnayi:wv:${post.id}`;
    if (sessionStorage.getItem(key)) return;
    sessionStorage.setItem(key, "1");
  } catch {}
  enqueueEvent({ type: "view", targetId: post.id, at: Date.now() });
}, [post.id]);
```
4. Seconds: in `handleVideoProgress` (line 153) after `setProgress(...)` add:
```ts
progressRef.current = (time / duration) * 100;
const d = time - lastTRef.current;
if (d > 0 && d <= 6) secAccRef.current += d;
lastTRef.current = time;
lastDurRef.current = duration;
```
   (`timeupdate` only fires during playback/seek — seek jumps >6s are not credited.)
5. Heartbeat + final flush effect:
```ts
useEffect(() => {
  const flush = () => {
    if (secAccRef.current < 1) return;
    const sec = Math.round(secAccRef.current);
    secAccRef.current = 0;
    enqueueEvent({
      type: "progress",
      targetId: post.id,
      meta: { pct: Math.round(progressRef.current ?? 0), sec, dur: lastDurRef.current },
      at: Date.now(),
    });
  };
  const id = setInterval(() => {
    if (secAccRef.current >= 2) {
      const sec = Math.round(secAccRef.current);
      secAccRef.current = 0;
      enqueueEvent({
        type: "progress",
        targetId: post.id,
        meta: { pct: Math.round(progressRef.current ?? 0), sec, dur: lastDurRef.current },
        at: Date.now(),
      });
    }
  }, 10_000);
  window.addEventListener("pagehide", flush);
  return () => {
    window.removeEventListener("pagehide", flush);
    clearInterval(id);
    flush();
  };
}, [post.id]);
```
   (`batch-events` also flushes its queue on pagehide/visibilitychange; unmount flush covers client-side navigation.)
6. **Test:** `npm run typecheck`.

### T4. Profile visits

**File:** `src/app/(main)/u/[username]/ProfileClient.tsx`

1. `import { enqueueEvent } from "@/lib/batch-events";`
2. After the `useFollow` line (33) add:
```ts
useEffect(() => {
  if (!user || isOwn) return;
  try {
    const key = `getnayi:pv:${user.id}`;
    if (sessionStorage.getItem(key)) return;
    sessionStorage.setItem(key, "1");
  } catch {}
  enqueueEvent({ type: "profile_visit", targetId: user.id, at: Date.now() });
}, [user?.id, isOwn]);
```
   (`user === undefined` loading state guarded by `!user`; own profile excluded — a creator visiting their own profile is not a "visit".)
3. **Test:** `npm run typecheck`.

### T5. Product impressions (dock + desktop rail)

**Files:** `ProductDock.tsx`, `VideoSlide.tsx`, `FeedDesktopSide.tsx`

1. `ProductDock.tsx`:
   - `import { sendFeedEvents } from "../interactions";`
   - Props: add `active: boolean;` to `ProductDockProps`; destructure it.
   - Add effect (before `if (!first) return null`):
```ts
useEffect(() => {
  if (!active) return;
  const p = products[page];
  if (!p) return;
  try {
    const key = `getnayi:pi:${video.id}:${p.id}`;
    if (sessionStorage.getItem(key)) return;
    sessionStorage.setItem(key, "1");
  } catch {}
  sendFeedEvents([{ type: "product_impression", targetId: video.id, meta: { productId: p.id } }]);
}, [active, page, video.id, products]);
```
2. `VideoSlide.tsx` line 108: pass `active={active}` to `<ProductDock …>`.
3. `FeedDesktopSide.tsx` (rail = active video only):
```ts
useEffect(() => {
  if (!video || !primary) return;
  try {
    const key = `getnayi:pi:${video.id}:${primary.id}`;
    if (sessionStorage.getItem(key)) return;
    sessionStorage.setItem(key, "1");
  } catch {}
  sendFeedEvents([{ type: "product_impression", targetId: video.id, meta: { productId: primary.id } }]);
}, [video?.id, primary?.id, page]);
```
   (If the feed passes a NON-active video to the rail at any point, re-check the caller in `FeedNextClient` before relying on this gate — grep `FeedDesktopSide` usage; the rail is documented as `.fn-dt-right` showing the active slide's products.)
4. **Test:** `npm run typecheck` + `npm test` (ProductDock.test.tsx must get `active` prop — update its render calls: `active={true}`).

### T6. Tracking smoke (browser, before DB work)

- Dev server :3000 (already running). As the e2e billing user: scroll feed 3+ slides, swipe back once, open product dock, visit a profile, open `/video/<e2e id>`, watch ~15s.
- Assert in browser network tab (or PowerShell): POSTs to `/api/events/batch` return 204; then run SQL sanity AFTER migrations (T7) — before migrations the new types are DROPPED by `KNOWN_TYPES`… **therefore order matters**: T1 client code will accept the new types but the ROUTE's `sanitizeEvents` (updated in T1) forwards them while `record_events_batch` (DB) still lacks allowlist → they'd hit the CHECK/allowlist and be skipped by the RPC (`continue`). So smoke pre-migration = 204s only; row verification happens in T8. Keep T6 light: typecheck/lint pass + beacon 204s observed.

---

## Milestone 2 — Database (show SQL in chat → apply → verify)

### T7. Migration `2026-09-28-0006_analytics_tracking.sql`

Full content (show verbatim in chat first, then apply via Supabase MCP — find the SQL-execution tool with `search("supabase execute sql")` — fallback: Supabase SQL editor; the file lives in `supabase/migrations/` either way):

```sql
-- Creator analytics expansion (1/2): tracking foundations.
--   * watch_progress gains seconds_watched (cumulative per viewer/video,
--     capped per heartbeat — O(1) all-time totals for drilldowns).
--   * interaction_events accepts 'progress' (heartbeat ledger — windowed watch
--     time/completion come from these timestamped rows), 'profile_visit',
--     'product_impression'.
--   * record_events_batch v2: allowlist + per-heartbeat sec clamp (0..15).
--   * store_click trigger wires the dead ProductLink.clickCount counter via the
--     existing record_product_click() (single source of truth).
-- Apply via Supabase SQL editor / MCP. Hand-authored; never ORM-pushed.

-- 1. Cumulative watch seconds (all-time per video/viewer).
alter table public.watch_progress
  add column if not exists seconds_watched integer not null default 0;

-- 2. New event types. Constraint name is the auto-name of the inline check.
alter table public.interaction_events
  drop constraint if exists interaction_events_event_type_check;
alter table public.interaction_events
  add constraint interaction_events_event_type_check check (event_type = any (array[
    'view','like','save','share','comment','follow','product_open','store_click',
    'referral_visit','progress','profile_visit','product_impression'
  ]));

-- 3. profile_visit lookups (target_id has no index today).
create index if not exists idx_interaction_events_profile_visit
  on public.interaction_events (target_id, created_at desc)
  where event_type = 'profile_visit';

-- 4. record_events_batch v2 — same contract, progress now ALSO writes a
--    timestamped ledger row (watch time + windowed completion source) and
--    accumulates seconds_watched. pct path unchanged (greatest-upsert).
create or replace function public.record_events_batch(p_events jsonb)
returns integer
language plpgsql
security definer
set search_path to 'public', 'pg_temp'
as $function$
declare
  v_uid text;
  v_count integer := 0;
  ev jsonb;
  v_type text;
  v_video text;
  v_product text;
  v_target text;
  v_ref text;
  v_pct integer;
  v_sec integer;
  v_meta jsonb;
begin
  if p_events is null or jsonb_typeof(p_events) <> 'array' then
    return 0;
  end if;

  begin
    v_uid := auth.uid()::text;
  exception when others then
    v_uid := null;
  end;

  for ev in select * from jsonb_array_elements(p_events) loop
    v_type := nullif(ev->>'type', '');
    if v_type is null or v_type not in (
      'view','like','save','share','comment','follow','product_open','store_click',
      'referral_visit','progress','profile_visit','product_impression'
    ) then
      continue;
    end if;

    v_video := nullif(ev->>'videoId', '');
    v_product := nullif(ev->>'productLinkId', '');
    v_target := nullif(ev->>'targetId', '');
    v_ref := nullif(ev->>'refCode', '');

    if v_type = 'progress' then
      v_pct := coalesce((ev->'meta'->>'pct')::integer, 0);
      v_pct := greatest(0, least(100, v_pct));
      -- Client-controlled: digits only, then clamp. One heartbeat credits ≤15s
      -- so alternating senders cannot inflate watch time beyond real time.
      v_sec := case when (ev->'meta'->>'sec') ~ '^[0-9]+$'
                    then (ev->'meta'->>'sec')::integer else 0 end;
      v_sec := greatest(0, least(15, v_sec));
      if v_video is not null and v_uid is not null then
        insert into public.watch_progress (video_id, viewer_id, pct, updated_at, seconds_watched)
        values (v_video, v_uid, v_pct, now(), v_sec)
        on conflict (video_id, viewer_id)
        do update set pct = greatest(public.watch_progress.pct, excluded.pct),
                      seconds_watched = public.watch_progress.seconds_watched + excluded.seconds_watched,
                      updated_at = now();
        -- Sanitized meta only: analytics casts pct/sec/dur.
        v_meta := jsonb_strip_nulls(jsonb_build_object(
          'pct', v_pct,
          'sec', v_sec,
          'dur', case when (ev->'meta'->>'dur') ~ '^[0-9]+$'
                      then (ev->'meta'->>'dur')::integer end
        ));
        insert into public.interaction_events (viewer_id, event_type, video_id, meta)
        values (v_uid, 'progress', v_video, v_meta);
        v_count := v_count + 1;
      end if;
      continue;
    end if;

    insert into public.interaction_events
      (viewer_id, event_type, video_id, product_link_id, target_id, ref_code, meta)
    values
      (v_uid, v_type, v_video, v_product, v_target, v_ref, coalesce(ev->'meta', '{}'::jsonb));
    v_count := v_count + 1;
  end loop;

  return v_count;
end;
$function$;

revoke all on function public.record_events_batch(jsonb) from public;
grant execute on function public.record_events_batch(jsonb) to anon, authenticated, service_role;

-- 5. store_click → authoritative outbound click counters (the long-dead
--    record_product_click finally gets exactly one caller: this trigger).
create or replace function public.on_store_click_increment()
returns trigger
language plpgsql
security definer
set search_path to 'public', 'pg_temp'
as $function$
begin
  if new.event_type = 'store_click' and new.product_link_id is not null then
    perform public.record_product_click(new.product_link_id);
  end if;
  return new;
end;
$function$;

drop trigger if exists trg_interaction_store_click on public.interaction_events;
create trigger trg_interaction_store_click
  after insert on public.interaction_events
  for each row
  execute function public.on_store_click_increment();
```

**Verify after apply:**
```sql
-- constraint has 12 types, column exists, trigger exists
select conname, pg_get_constraintdef(oid) from pg_constraint
 where conrelid = 'public.interaction_events'::regclass and contype = 'c';
select column_name from information_schema.columns
 where table_name = 'watch_progress' and column_name = 'seconds_watched';
select tgname from pg_trigger where tgname = 'trg_interaction_store_click';
-- no old get_video_analytics/get_creator_analytics signature clash yet (T8/T9)
```

### T8. Migration `2026-09-28-0007_creator_analytics_v2.sql` — creator RPC

Contract decisions (bake into the SQL):
- Signature `(p_days integer default 30, p_from timestamptz default null, p_to timestamptz default null)`; DROP the old `(integer)` first to avoid overload ambiguity for PostgREST.
- Window: explicit `p_from..p_to` (calendar ranges) OR rolling `p_to(now)..now-p_days`. Prev window = same length immediately before.
- Scope predicate (ONE pass, handles video-scoped + target-scoped events):
```sql
from public.interaction_events e
left join public."Video" v on v."id" = e.video_id
left join public."Category" c on c."id" = v."categoryId"
where e.created_at >= v_prev_start
  and (
    (e.video_id is not null and v."creatorId" = v_uid and v."deletedAt" is null)
    or (e.video_id is null and e.target_id = v_uid
        and e.event_type in ('follow','profile_visit'))
  )
```
- RPC returns **raw counts only** (both windows); all rates/funnels/deltas derived in `src/lib/analytics/derive.ts` (unit-testable, keeps SQL small).

Write the file with these sections (full SQL, executed as one migration):

```sql
-- Creator analytics expansion (2/2): get_creator_analytics v2.
-- Raw aggregates for BOTH windows (current = [v_start, v_end), previous =
-- same length before v_start) so the API can derive every delta. Scoping:
-- video events via creator's videos; follow/profile_visit via target_id
-- (their video_id IS NULL). Watch time = sum of sanitized heartbeat 'sec'.
-- Derived rates/funnels live in src/lib/analytics/derive.ts (tested).

drop function if exists public.get_creator_analytics(integer);

create or replace function public.get_creator_analytics(
  p_days integer default 30,
  p_from timestamptz default null,
  p_to timestamptz default null
)
returns jsonb
language plpgsql
stable security definer
set search_path to 'public', 'pg_temp'
as $function$
declare
  v_uid text := auth.uid()::text;
  v_now timestamptz := now();
  v_end timestamptz;
  v_start timestamptz;
  v_prev_start timestamptz;
  v_span interval;
  v_days integer;
  v_totals jsonb := '{}'::jsonb;
  v_daily jsonb := '[]'::jsonb;
  v_top jsonb := '[]'::jsonb;
  v_sources jsonb := '[]'::jsonb;
  v_channels jsonb := '[]'::jsonb;
  v_categories jsonb := '[]'::jsonb;
  v_products jsonb := '[]'::jsonb;
  v_target jsonb := '{}'::jsonb;
  v_viewers jsonb := '{}'::jsonb;
  v_completion jsonb := '{}'::jsonb;
  v_prev_completion jsonb := '{}'::jsonb;
  v_meta jsonb := '{}'::jsonb;
begin
  if v_uid is null then
    return null;
  end if;

  v_end := coalesce(p_to, v_now);
  if p_from is not null then
    v_start := least(p_from, v_end);
  else
    v_days := least(greatest(coalesce(p_days, 30), 1), 90);
    v_start := v_end - make_interval(days => v_days);
  end if;
  v_span := v_end - v_start;
  v_prev_start := v_start - v_span;
  v_days := greatest(1, ceil(extract(epoch from v_span) / 86400.0)::integer);

  -- 1) Two-window aggregate over scoped events (video + target scoped).
  select coalesce(jsonb_build_object(
    'views',            count(*) filter (where e.event_type = 'view' and e.created_at >= v_start),
    'uniqueViewers',    count(distinct e.viewer_id) filter (where e.event_type = 'view' and e.viewer_id is not null and e.created_at >= v_start),
    'likes',            count(*) filter (where e.event_type = 'like' and e.created_at >= v_start),
    'saves',            count(*) filter (where e.event_type = 'save' and e.created_at >= v_start),
    'shares',           count(*) filter (where e.event_type = 'share' and e.created_at >= v_start),
    'comments',         count(*) filter (where e.event_type = 'comment' and e.created_at >= v_start),
    'productOpens',     count(*) filter (where e.event_type = 'product_open' and e.created_at >= v_start),
    'productImpressions', count(*) filter (where e.event_type = 'product_impression' and e.created_at >= v_start),
    'storeClicks',      count(*) filter (where e.event_type = 'store_click' and e.created_at >= v_start),
    'watchSec',         coalesce(sum(case when e.event_type = 'progress' and e.created_at >= v_start
                                          then (e.meta->>'sec')::integer else 0 end), 0),
    'prevViews',        count(*) filter (where e.event_type = 'view' and e.created_at < v_start),
    'prevUniqueViewers',count(distinct e.viewer_id) filter (where e.event_type = 'view' and e.viewer_id is not null and e.created_at < v_start),
    'prevLikes',        count(*) filter (where e.event_type = 'like' and e.created_at < v_start),
    'prevSaves',        count(*) filter (where e.event_type = 'save' and e.created_at < v_start),
    'prevShares',       count(*) filter (where e.event_type = 'share' and e.created_at < v_start),
    'prevComments',     count(*) filter (where e.event_type = 'comment' and e.created_at < v_start),
    'prevProductOpens', count(*) filter (where e.event_type = 'product_open' and e.created_at < v_start),
    'prevProductImpressions', count(*) filter (where e.event_type = 'product_impression' and e.created_at < v_start),
    'prevStoreClicks',  count(*) filter (where e.event_type = 'store_click' and e.created_at < v_start),
    'prevWatchSec',     coalesce(sum(case when e.event_type = 'progress' and e.created_at < v_start
                                          then (e.meta->>'sec')::integer else 0 end), 0),
    'lastEvent',        max(e.created_at)
  ), '{}'::jsonb)
  into v_totals
  from public.interaction_events e
  left join public."Video" v on v."id" = e.video_id
  left join public."Category" c on c."id" = v."categoryId"
  where e.created_at >= v_prev_start
    and (
      (e.video_id is not null and v."creatorId" = v_uid and v."deletedAt" is null)
      or (e.video_id is null and e.target_id = v_uid
          and e.event_type in ('follow','profile_visit'))
    );

  -- 2) Windowed completion (from heartbeat pct): viewers reaching >=90%
  --    (completed) / >=15% (hooked). Current AND previous window.
  select coalesce(jsonb_build_object(
    'viewers', count(*),
    'completed', count(*) filter (where t.mx >= 90),
    'hooked', count(*) filter (where t.mx >= 15)
  ), '{}') into v_completion
  from (
    select e.viewer_id,
           max(greatest(0, least(100, coalesce(e.meta->>'pct','0')::integer))) as mx
    from public.interaction_events e
    join public."Video" v on v."id" = e.video_id
    where v."creatorId" = v_uid and v."deletedAt" is null
      and e.event_type = 'progress' and e.viewer_id is not null
      and e.created_at >= v_start
    group by e.viewer_id
  ) t;

  select coalesce(jsonb_build_object(
    'viewers', count(*),
    'completed', count(*) filter (where t.mx >= 90)
  ), '{}') into v_prev_completion
  from (
    select e.viewer_id,
           max(greatest(0, least(100, coalesce(e.meta->>'pct','0')::integer))) as mx
    from public.interaction_events e
    join public."Video" v on v."id" = e.video_id
    where v."creatorId" = v_uid and v."deletedAt" is null
      and e.event_type = 'progress' and e.viewer_id is not null
      and e.created_at >= v_prev_start and e.created_at < v_start
    group by e.viewer_id
  ) t;

  -- 3) New vs returning viewers (first-ever view on creator content in-window?).
  select coalesce(jsonb_build_object(
    'newViewers', count(*) filter (where p.viewer_id is null),
    'returningViewers', count(*) filter (where p.viewer_id is not null)
  ), '{}') into v_viewers
  from (
    select distinct e.viewer_id
    from public.interaction_events e
    join public."Video" v on v."id" = e.video_id
    where v."creatorId" = v_uid and v."deletedAt" is null
      and e.event_type = 'view' and e.viewer_id is not null
      and e.created_at >= v_start
  ) i
  left join (
    select distinct e.viewer_id
    from public.interaction_events e
    join public."Video" v on v."id" = e.video_id
    where v."creatorId" = v_uid and v."deletedAt" is null
      and e.event_type = 'view' and e.viewer_id is not null
      and e.created_at < v_start
  ) p on p.viewer_id = i.viewer_id;

  -- 4) Target-scoped: follows gained + profile visits (both windows).
  select coalesce(jsonb_build_object(
    'follows', count(*) filter (where e.event_type = 'follow' and e.created_at >= v_start
                                and coalesce(e.meta->>'following','true') <> 'false'),
    'profileVisits', count(*) filter (where e.event_type = 'profile_visit' and e.created_at >= v_start),
    'prevFollows', count(*) filter (where e.event_type = 'follow' and e.created_at < v_start
                                and coalesce(e.meta->>'following','true') <> 'false'),
    'prevProfileVisits', count(*) filter (where e.event_type = 'profile_visit' and e.created_at < v_start)
  ), '{}') into v_target
  from public.interaction_events e
  where e.target_id = v_uid
    and e.event_type in ('follow','profile_visit')
    and e.created_at >= v_prev_start;

  -- 5) Daily IST series (multi-metric; chart source).
  select coalesce(jsonb_agg(
    jsonb_build_object(
      'day', t.day, 'views', t.views, 'watchSec', t.watch_sec,
      'engagements', t.engagements, 'saves', t.saves, 'shares', t.shares,
      'productOpens', t.product_opens, 'storeClicks', t.store_clicks,
      'follows', t.follows, 'profileVisits', t.profile_visits
    ) order by t.day), '[]'::jsonb)
  into v_daily
  from (
    select to_char((e.created_at + interval '5 hours 30 minutes')::date, 'YYYY-MM-DD') as day,
           count(*) filter (where e.event_type = 'view') as views,
           coalesce(sum(case when e.event_type = 'progress' then (e.meta->>'sec')::integer else 0 end), 0) as watch_sec,
           count(*) filter (where e.event_type in ('like','save','share','comment')) as engagements,
           count(*) filter (where e.event_type = 'save') as saves,
           count(*) filter (where e.event_type = 'share') as shares,
           count(*) filter (where e.event_type = 'product_open') as product_opens,
           count(*) filter (where e.event_type = 'store_click') as store_clicks,
           count(*) filter (where e.event_type = 'follow' and coalesce(e.meta->>'following','true') <> 'false') as follows,
           count(*) filter (where e.event_type = 'profile_visit') as profile_visits
    from public.interaction_events e
    left join public."Video" v on v."id" = e.video_id
    where e.created_at >= v_start
      and (
        (e.video_id is not null and v."creatorId" = v_uid and v."deletedAt" is null)
        or (e.video_id is null and e.target_id = v_uid
            and e.event_type in ('follow','profile_visit'))
      )
    group by 1
  ) t;

  -- 6) Top videos (windowed; per-video completion from heartbeat viewers).
  select coalesce(jsonb_agg(t.item order by t.views desc, t.likes desc, t.video_id), '[]'::jsonb)
  into v_top
  from (
    select jsonb_build_object(
      'videoId', a.video_id,
      'title', a.title,
      'createdAt', a.created_at,
      'views', a.views,
      'likes', a.likes,
      'saves', a.saves,
      'shares', a.shares,
      'comments', a.comments,
      'uniqueViewers', a.uniq,
      'watchSec', a.watch_sec,
      'impressions', a.impr,
      'productOpens', a.popens,
      'storeClicks', a.sclicks,
      'completionPct', case when coalesce(w.viewers, 0) = 0 then 0
                            else round(100.0 * w.completed / w.viewers)::integer end
    ) as item,
    a.views, a.likes, a.video_id
    from (
      select e.video_id,
             coalesce(nullif(v.title, ''), 'Untitled video') as title,
             min(v."createdAt") as created_at,
             count(*) filter (where e.event_type = 'view') as views,
             count(*) filter (where e.event_type = 'like') as likes,
             count(*) filter (where e.event_type = 'save') as saves,
             count(*) filter (where e.event_type = 'share') as shares,
             count(*) filter (where e.event_type = 'comment') as comments,
             count(distinct e.viewer_id) filter (where e.event_type = 'view' and e.viewer_id is not null) as uniq,
             coalesce(sum(case when e.event_type = 'progress' then (e.meta->>'sec')::integer else 0 end), 0) as watch_sec,
             count(*) filter (where e.event_type = 'product_impression') as impr,
             count(*) filter (where e.event_type = 'product_open') as popens,
             count(*) filter (where e.event_type = 'store_click') as sclicks
      from public.interaction_events e
      join public."Video" v on v."id" = e.video_id
      where v."creatorId" = v_uid
        and v."deletedAt" is null
        and e.video_id is not null
        and e.created_at >= v_start
      group by e.video_id, v.title
      having count(*) filter (where e.event_type = 'view') > 0
      order by views desc, likes desc
      limit 10
    ) a
    left join (
      select xm.video_id, xm.viewers, xm.completed
      from (
        select x.video_id,
               count(*) as viewers,
               count(*) filter (where x.mx >= 90) as completed
        from (
          select x2.video_id, x2.viewer_id,
                 max(greatest(0, least(100, coalesce(x2.meta->>'pct','0')::integer))) as mx
          from public.interaction_events x2
          join public."Video" v2 on v2."id" = x2.video_id
          where v2."creatorId" = v_uid and v2."deletedAt" is null
            and x2.event_type = 'progress' and x2.viewer_id is not null
            and x2.created_at >= v_start
          group by x2.video_id, x2.viewer_id
        ) x
        group by x.video_id
      ) xm
    ) w on w.video_id = a.video_id
  ) t;

  -- 7) Traffic sources (views by meta.source, windowed).
  select coalesce(jsonb_agg(jsonb_build_object('source', s.src, 'views', s.c) order by s.c desc, s.src), '[]'::jsonb)
  into v_sources
  from (
    select coalesce(nullif(e.meta->>'source', ''), 'unknown') as src,
           count(*) as c
    from public.interaction_events e
    join public."Video" v on v."id" = e.video_id
    where v."creatorId" = v_uid and v."deletedAt" is null
      and e.event_type = 'view'
      and e.created_at >= v_start
    group by 1
  ) s;

  -- 8) Share channels (share events' meta.channel — 'device' | 'copy' etc).
  select coalesce(jsonb_agg(jsonb_build_object('channel', ch.name, 'shares', ch.c) order by ch.c desc, ch.name), '[]'::jsonb)
  into v_channels
  from (
    select coalesce(nullif(e.meta->>'channel', ''), 'unknown') as name,
           count(*) as c
    from public.interaction_events e
    join public."Video" v on v."id" = e.video_id
    where v."creatorId" = v_uid and v."deletedAt" is null
      and e.event_type = 'share'
      and e.created_at >= v_start
    group by 1
  ) ch;

  -- 9) Categories (windowed events grouped by the video's category).
  select coalesce(jsonb_agg(jsonb_build_object('name', g.name, 'views', g.views, 'storeClicks', g.sclicks, 'watchSec', g.watch_sec) order by g.views desc, g.name), '[]'::jsonb)
  into v_categories
  from (
    select coalesce(nullif(c.name, ''), 'Uncategorized') as name,
           count(*) filter (where e.event_type = 'view') as views,
           count(*) filter (where e.event_type = 'store_click') as sclicks,
           coalesce(sum(case when e.event_type = 'progress' then (e.meta->>'sec')::integer else 0 end), 0) as watch_sec
    from public.interaction_events e
    join public."Video" v on v."id" = e.video_id
    left join public."Category" c on c."id" = v."categoryId"
    where v."creatorId" = v_uid and v."deletedAt" is null
      and e.video_id is not null
      and e.created_at >= v_start
    group by 1
    having count(*) filter (where e.event_type in ('view','product_impression','product_open','store_click','progress')) > 0
  ) g;

  -- 10) Products: every ProductLink on the creator's videos (zeros included).
  select coalesce(jsonb_agg(jsonb_build_object(
      'id', pl_agg.id, 'title', pl_agg.title,
      'impressions', pl_agg.impr, 'opens', pl_agg.op, 'storeClicks', pl_agg.clicks
    ) order by pl_agg.clicks desc, pl_agg.op desc, pl_agg.title), '[]'::jsonb)
  into v_products
  from (
    select pl."id" as id,
           coalesce(nullif(pl."title", ''), 'Product') as title,
           count(*) filter (where e.event_type = 'product_impression') as impr,
           count(*) filter (where e.event_type = 'product_open') as op,
           count(*) filter (where e.event_type = 'store_click') as clicks
    from public."ProductLink" pl
    join public."Video" v on v."id" = pl."videoId"
      and v."creatorId" = v_uid and v."deletedAt" is null
    left join public.interaction_events e
      on e.product_link_id = pl."id"
     and e.created_at >= v_start
     and e.event_type in ('product_impression','product_open','store_click')
    group by pl."id", pl."title"
  ) pl_agg;

  -- 11) meta: videos published (both windows) + freshness. Freshness reuses
  --     the aggregate row already scanned in (1) — no extra full-table pass.
  select coalesce(jsonb_build_object(
    'videosPublished', count(*) filter (where v."createdAt" >= v_start),
    'prevVideosPublished', count(*) filter (where v."createdAt" < v_start)
  ), '{}') into v_meta
  from public."Video" v
  where v."creatorId" = v_uid and v."deletedAt" is null
    and v."status" = 'PUBLISHED'
    and v."createdAt" >= v_prev_start;

  v_meta := v_meta || jsonb_build_object('freshness', v_totals->'lastEvent');
  v_totals := v_totals - 'lastEvent';

  return jsonb_build_object(
    'days', v_days,
    'range', jsonb_build_object('from', v_start, 'to', v_end),
    'totals', v_totals,
    'completion', jsonb_build_object('current', v_completion, 'prev', v_prev_completion),
    'viewers', v_viewers,
    'target', v_target,
    'daily', v_daily,
    'top', v_top,
    'sources', v_sources,
    'shareChannels', v_channels,
    'categories', v_categories,
    'products', v_products,
    'meta', v_meta
  );
end;
$function$;

revoke all on function public.get_creator_analytics(integer, timestamptz, timestamptz) from public;
grant execute on function public.get_creator_analytics(integer, timestamptz, timestamptz) to authenticated, service_role;
```

**Verify after apply:** SQL `select public.get_creator_analytics(7);` returns null (no JWT) — expected. Real verification in T13/T20 via the API as the e2e creator.

### T9. Migration part of `get_video_analytics` v2 (append to 0007)

Append to the same file (still one `create or replace function public.get_video_analytics(p_video_id text)`), keeping everything from `202609200002` and ADDING to the returned object:
- `'watchSec'`: `coalesce(sum((e.meta->>'sec')::integer) filter progress, 0)` — all-time (drilldown is all-time today; keep consistent, label it).
- `'avgWatchSec'`: `watchSec / greatest(uniqueViewers,1)` (integer division w/ rounding — or return raw and derive in UI; return raw `watchSec` + reuse existing `uniqueViewers`).
- `'impressions'`: count `product_impression`.
- `'followsGained'`: count `follow` where `meta->>'videoId' = p_video_id` and following ≠ false (needs the T2 client meta).
- `'sources'`: `meta.source` of view events for this video (windowless), threshold-gated in API.
- `'shareChannels'`: `meta.channel` of share events for this video.
- `'funnel'`: `{views, engagements(like+save+share+comment), productOpens, storeClicks}` — plain counts.
- `'vsAverage'`: creator's all-time per-video means over their videos with ≥1 view:
```sql
select jsonb_build_object(
  'avgViews', coalesce(round(avg(t.views)), 0),
  'avgSaveRate', coalesce(round(avg(t.save_rate)), 0),
  'avgStoreCtr', coalesce(round(avg(t.ctr)), 0)
) into v_vs
from (
  select v2."id",
         count(*) filter (where e.event_type='view') as views,
         case when count(*) filter (where e.event_type='view') > 0
              then 100.0 * count(*) filter (where e.event_type='save')
                        / count(*) filter (where e.event_type='view') else 0 end as save_rate,
         case when count(*) filter (where e.event_type='product_open') > 0
              then 100.0 * count(*) filter (where e.event_type='store_click')
                        / count(*) filter (where e.event_type='product_open') else 0 end as ctr
  from public."Video" v2
  left join public.interaction_events e on e.video_id = v2."id"
  where v2."creatorId" = v_creator_id and v2."deletedAt" is null
  group by v2."id"
  having count(*) filter (where e.event_type='view') > 0
) t;
```
  (then include this video's own values in the same payload so the UI can diff without another call).
- Keep existing keys untouched (`video`, `views`, `uniqueViewers`, counts, `retention`, `products`).

Same grant block. Revoke the OLD `(text)` signature first? Signature unchanged (`text`) → `create or replace` suffices; no drop needed.

---

## Milestone 3 — API layer (test-first: derive / insights / threshold / csv / routes)

### T10. `src/lib/analytics/derive.ts` (+ `threshold.ts`) — test first

**File (new):** `src/lib/analytics/derive.test.ts` written BEFORE implementation. Pure functions, no I/O.

Types (exported) — the RPC raw shape:
```ts
export type RpcCreatorRaw = {
  days: number;
  range: { from: string; to: string };
  totals: Record<string, number>;      // views, uniqueViewers, likes, saves, shares,
                                       // comments, productOpens, productImpressions,
                                       // storeClicks, watchSec + prev* twins
  completion: { current: { viewers: number; completed: number; hooked?: number };
                prev: { viewers: number; completed: number } };
  viewers: { newViewers: number; returningViewers: number };
  target: { follows: number; profileVisits: number; prevFollows: number; prevProfileVisits: number };
  daily: Array<{ day: string; views: number; watchSec: number; engagements: number;
                 saves: number; shares: number; productOpens: number;
                 storeClicks: number; follows: number; profileVisits: number }>;
  top: Array<{ videoId: string; title: string; createdAt: string; views: number;
               likes: number; saves: number; shares: number; comments: number;
               uniqueViewers: number; watchSec: number; impressions: number;
               productOpens: number; storeClicks: number; completionPct: number }>;
  sources: Array<{ source: string; views: number }>;
  shareChannels: Array<{ channel: string; shares: number }>;
  categories: Array<{ name: string; views: number; storeClicks: number; watchSec: number }>;
  products: Array<{ id: string; title: string; impressions: number; opens: number;
                    storeClicks: number }>;
  meta: { videosPublished: number; prevVideosPublished: number; freshness: string | null };
};
```

`deriveAnalytics(raw: RpcCreatorRaw): AnalyticsPayload` computes:
- `totals.engagements = likes + saves + shares + comments`; `prevEngagements` likewise.
- `engagementRate = views > 0 ? round(100 * engagements / views, 1) : 0` (same for prev).
- `avgWatchSec = uniqueViewers > 0 ? Math.round(watchSec / uniqueViewers) : 0` (prev twin).
- `completionPct = completion.current.viewers > 0 ? round(100*completed/viewers,1) : 0` (prev twin from `completion.prev`).
- `productCtr = productImpressions > 0 ? round(100 * storeClicks / productImpressions, 1) : 0` (prev twin).
- `funnel = { views, engagements, productOpens, storeClicks, rates: stepRates }` where each `rate = prevStep > 0 ? round(100*step/prevStep,1) : 0`, first rate always 100.
- `profileToFollowRate = profileVisits > 0 ? round(100 * follows / profileVisits, 1) : 0`.
- `deltas`: for every KPI pair `(now, prev)` → `{ now, prev, pct: prev > 0 ? round(100*(now-prev)/prev,1) : null, dir: 'up'|'down'|'flat' }`; when `prev === 0 && now > 0` → `{pct: null, dir: 'new'}`. KPI list: views, uniqueViewers, watchSec, avgWatchSec, completionPct, engagements, engagementRate, productOpens, productImpressions, productCtr, storeClicks, follows, profileVisits; **plus `videosPublished` sourced from `raw.meta.videosPublished` / `raw.meta.prevVideosPublished`** (it lives in meta, not totals).
- Pass-through: daily, top, sources, shareChannels, categories, products, viewers, range, days, freshness.

Tests (minimum): rates guard division by zero; delta `prev=0 now=5 → dir:'new', pct:null`; delta sign correctness; funnel step rates; round to 1 decimal; `deriveAnalytics` preserves daily/top arrays.

`src/lib/analytics/threshold.ts`:
```ts
/** Groups items with value < min into one aggregate row (label = otherLabel).
 *  Privacy floor: creator dashboards never show sources/channels/categories
 *  with fewer than `min` events. */
export function groupRare<T extends { value: number }>(
  items: T[], min = 5,
  otherLabel = "Other"
): Array<T & { value: number } | { source?: never; channel?: never; name?: never; value: number; label: string }> 
```
Simpler concrete signatures (avoid the union gymnastics — write three tiny helpers or one generic keyed on a label field):
```ts
export function groupRareByKey<T extends Record<string, unknown>>(
  items: Array<T & { value: number }>,
  key: keyof T & string,
  min = 5,
  otherLabel = "Other"
): Array<{ [k: string]: unknown; label: string; value: number }> {
  const kept = items.filter((i) => i.value >= min).map((i) => ({ ...i, label: String(i[key]) }));
  const restSum = items.filter((i) => i.value < min).reduce((s, i) => s + i.value, 0);
  if (restSum > 0) kept.push({ [key]: otherLabel, label: otherLabel, value: restSum } as never);
  return kept;
}
```
(Implementation detail: keep it boring — map each to `{label, value, ...orig}`; tests: 4+6 with min 5 → [{label:'big',6},{label:'Other',4}]; all-below-min folds into one; empty input → [].)
**Apply it in `deriveAnalytics`** to `sources` (key `source`), `shareChannels` (key `channel`), `categories` (key `name`) with `min = 5`.

**Run:** `npm test` green before moving on.

### T11. `src/lib/analytics/insights.ts` — test first

```ts
import type { AnalyticsPayload } from "./derive";

export type Insight = { id: string; title: string; body: string; tone: "up" | "down" | "neutral" };

/** Deterministic, threshold-gated observations. Returns [] when the data
 *  cannot honestly support a claim — never generic filler. */
export function buildInsights(p: AnalyticsPayload): Insight[] {
  const out: Insight[] = [];
  // R1: newest video's saves vs the mean saves of other videos this period.
  const sorted = [...p.top].sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));
  const [newest, ...rest] = sorted;
  if (newest && rest.length >= 2) {
    const mean = rest.reduce((s, v) => s + v.saves, 0) / rest.length;
    if (mean >= 2 || newest.saves >= 2) {
      const ratio = mean > 0 ? newest.saves / mean : null;
      if (ratio !== null && (ratio >= 1.3 || ratio <= 0.7)) {
        out.push({
          id: "top-video-saves",
          title: ratio >= 1.3 ? "Your latest video is saving better than usual"
                              : "Your latest video is getting fewer saves than usual",
          body: `"${newest.title}" has ${newest.saves} save${newest.saves === 1 ? "" : "s"} — ${ratio.toFixed(1)}× your average of ${mean.toFixed(1)} per video this period.`,
          tone: ratio >= 1.3 ? "up" : "down",
        });
      }
    }
  }
  // R2: product clicks vs previous period (±10% threshold).
  const now = p.totals.storeClicks, prev = p.totals.prevStoreClicks;
  if (prev >= 5 || now >= 5) {
    if (prev === 0) {
      out.push({ id: "product-clicks-start", title: "Outbound clicks just started",
        body: `${now} store click${now === 1 ? "" : "s"} this period, up from none before.`, tone: "up" });
    } else {
      const pct = Math.round(((now - prev) / prev) * 100);
      if (Math.abs(pct) >= 10) out.push({
        id: "product-clicks",
        title: pct > 0 ? "Store clicks are climbing" : "Store clicks slipped",
        body: `${now} this period vs ${prev} last period (${pct > 0 ? "+" : ""}${pct}%).`,
        tone: pct > 0 ? "up" : "down",
      });
    }
  }
  // R3: completion change (±10 points).
  const cNow = p.completionPct, cPrev = p.prevCompletionPct;
  if (p.completion.current.viewers >= 5 && p.completion.prev.viewers >= 5) {
    const d = Math.round((cNow - cPrev) * 10) / 10;
    if (Math.abs(d) >= 10) out.push({
      id: "completion-shift",
      title: d > 0 ? "Viewers are watching further" : "Viewers are dropping off earlier",
      body: `Completion moved from ${cPrev}% to ${cNow}% (${d > 0 ? "+" : ""}${d} points).`,
      tone: d > 0 ? "up" : "down",
    });
  }
  // R4: best category by store clicks (>=2 categories with >=10 views each).
  const viable = p.categories.filter((c) => c.views >= 10);
  if (viable.length >= 2) {
    const best = [...viable].sort((a, b) => b.storeClicks - a.storeClicks)[0];
    const others = viable.filter((c) => c.name !== best.name);
    const bestOther = Math.max(...others.map((c) => c.storeClicks));
    if (best.storeClicks >= 3 && best.storeClicks > bestOther) {
      out.push({ id: "best-category",
        title: `${best.name} content drives your outbound clicks`,
        body: `${best.storeClicks} store clicks from ${best.name} videos this period — your strongest category.`,
        tone: "up" });
    }
  }
  return out;
}
```
Tests: each rule fires only above threshold; `prev=0` case; viewers < 5 suppresses R3; empty payload → `[]`; R1 ignores when fewer than 3 videos.

> Type note: `deriveAnalytics` must expose `completionPct` + `prevCompletionPct` + `totals.prevStoreClicks` for the above — include them in derive's delta work (T10) or read from raw there; whichever, keep `buildInsights` pure and tested.

### T12. `src/lib/analytics/csv.ts` — test first

```ts
export function csvEscape(v: string | number): string {
  const s = String(v);
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}
export function analyticsToCsv(p: AnalyticsPayload): string {
  const rows: Array<Array<string | number>> = [];
  rows.push(["Getnayi analytics", `range ${p.range.label}`, `${p.range.from} to ${p.range.to}`]);
  rows.push([]);
  rows.push(["metric", "value", "previous period"]);
  for (const [k, v] of Object.entries(p.totals)) {
    if (typeof v === "number") rows.push([k, v, (p.totals as Record<string, number>)[`prev${k[0].toUpperCase()}${k.slice(1)}`] ?? ""]);
  }
  rows.push([]);
  rows.push(["day", "views", "watchSec", "engagements", "saves", "shares", "follows", "profileVisits", "productOpens", "storeClicks"]);
  for (const d of p.daily) rows.push([d.day, d.views, d.watchSec, d.engagements, d.saves, d.shares, d.follows, d.profileVisits, d.productOpens, d.storeClicks]);
  rows.push([]);
  rows.push(["video", "views", "likes", "saves", "shares", "comments", "watchSec", "completionPct", "productOpens", "storeClicks"]);
  for (const t of p.top) rows.push([t.title, t.views, t.likes, t.saves, t.shares, t.comments, t.watchSec, t.completionPct, t.productOpens, t.storeClicks]);
  return rows.map((r) => r.map(csvEscape).join(",")).join("\n");
}
```
Tests: escape commas/quotes/newlines; empty rows render as empty lines; totals round-trip.

### T13. Analytics route — range param + derive pipeline

**File:** `src/app/api/creator/analytics/route.ts` (rewrite GET body)

```ts
import { deriveAnalytics, type RpcCreatorRaw } from "@/lib/analytics/derive";

const DAY_MS = 86_400_000;
const IST_OFFSET_MS = 5.5 * 60 * 60 * 1000;

type RangeSpec = { id: string; days: number; from: number; to: number };

/** Server owns range math: clients send an id, never timestamps. IST calendar
 *  months for month ranges; rolling windows otherwise (matches prev-window). */
function resolveRange(id: string, now = Date.now()): RangeSpec | null {
  const ist = new Date(now + IST_OFFSET_MS);
  const y = ist.getUTCFullYear(), m = ist.getUTCMonth(), dayOfMonth = ist.getUTCDate();
  const firstThisMonth = Date.UTC(y, m, 1) - IST_OFFSET_MS;
  const firstNextMonth = Date.UTC(m === 11 ? y + 1 : y, m === 11 ? 0 : m + 1, 1) - IST_OFFSET_MS;
  const firstPrevMonth = Date.UTC(m === 0 ? y - 1 : y, m === 0 ? 11 : m - 1, 1) - IST_OFFSET_MS;
  switch (id) {
    case "today":      return { id, days: 1, from: firstThisMonth, to: now };
    case "this-month": return { id, days: dayOfMonth, from: firstThisMonth, to: now };
    case "last-month": return { id, days: Math.round((firstThisMonth - firstPrevMonth) / DAY_MS),
                                from: firstPrevMonth, to: firstThisMonth };
    default: {
      const m2 = /^d([0-9]{1,2})$/.exec(id);   // d7 / d28 / d30 / d90
      const n = m2 ? parseInt(m2[1], 10) : NaN;
      if (!Number.isFinite(n) || n < 1 || n > 90) return null;
      return { id, days: n, from: now - n * DAY_MS, to: now };
    }
  }
}
```
- Query param: `range` (default `d30`). `resolveRange` null → 400 `{error:"Bad range"}`.
- Call: `supabase.rpc("get_creator_analytics", { p_days: range.days, p_from: new Date(range.from).toISOString(), p_to: new Date(range.to).toISOString() })`.
- Response: `deriveAnalytics(data)` → `NextResponse.json({ analytics: { ...derived, range: {id, label, from, to, days} } }, { headers: { "Cache-Control": "no-store, private" } })`.
- 403/401/rate-limit logic unchanged. Keep `label` mapping: today→"Today", d7→"Last 7 days", d28→"Last 28 days", d30→"Last 30 days", d90→"Last 90 days", this-month→"This month", last-month→"Last month".

**Verify:** dev server, log in as e2e billing creator (credentials from session context), `GET /api/creator/analytics?range=d7` → 200 with new keys (numbers may be pre-tracking zeros — that's expected until T2-T5 traffic + T8 data flows).

### T14. Export route (new): `src/app/api/creator/analytics/export/route.ts`

- Copy the auth skeleton from the analytics route: `rateLimit` key `creator-analytics-export:${ipKey(request)}` limit **10**/min; session; `canViewAnalytics` 403 block identical; `resolveRange` (import from a shared place — move `resolveRange`/`RangeSpec`/`rangeLabel` into `src/lib/analytics/range.ts` in this task so route + export + tests share it; unit-test `resolveRange` last-month boundaries across a year edge and `today`).
- `deriveAnalytics(rpc)` → `analyticsToCsv(payload)` →
```ts
return new NextResponse(csv, {
  status: 200,
  headers: {
    "Content-Type": "text/csv; charset=utf-8",
    "Content-Disposition": `attachment; filename="getnayi-analytics-${range.id}-${new Date().toISOString().slice(0, 10)}.csv"`,
    "Cache-Control": "no-store, private",
  },
});
```
- Test: `src/lib/analytics/range.test.ts` (resolveRange matrix) — run `npm test`.

---

## Milestone 4 — Dashboard (`WorkspaceAnalytics.tsx` becomes the full suite)

Design Read: **Reading this as: a paid-creator analytics dashboard inside the existing creator workspace, for focused independent creators, with a monochrome-instrument (quiet data) language, leaning on the locked design system (pure black canvas, charcoal `wk-panel` surfaces, single orange only on the billing CTA — NOT on charts).**

### T15. Data layer + header + KPI grid + deltas + freshness + export

**Files:** `WorkspaceAnalytics.tsx`, `CreatorWorkspaceClient.tsx`

1. Replace `AnalyticsData` with the derive payload:
```ts
import type { AnalyticsPayload } from "@/lib/analytics/derive";
import type { Insight } from "@/lib/analytics/insights";

type RangeId = "today" | "d7" | "d28" | "d30" | "d90" | "this-month" | "last-month";
type RangeMeta = { id: RangeId; label: string };
const RANGES: RangeMeta[] = [
  { id: "today", label: "Today" },
  { id: "d7", label: "7 days" },
  { id: "d28", label: "28 days" },
  { id: "d30", label: "30 days" },
  { id: "d90", label: "90 days" },
  { id: "this-month", label: "This month" },
  { id: "last-month", label: "Last month" },
];
type AnalyticsData = AnalyticsPayload & { insights: Insight[] };
```
   - Note: `insights` come from the route (server-side `buildInsights` — keeps client bundle lean and the rules server-tested) OR computed client-side from the payload (simpler: route adds `insights: buildInsights(payload)` into the JSON). **Decision: server-side, in the analytics route** — add there: `const analytics = { ...deriveAnalytics(raw), range: {...}, }; (analytics as ...).insights = buildInsights(analytics)` (type: extend derive's return or intersect). Do this in T13's file when T15 needs it — one-line addition.
2. `rangeDays` state → `rangeId: RangeId = "d30"`; `load()` fetches `/api/creator/analytics?range=${rangeId}`; `load` dep `[rangeId]`.
3. Header (`wk-head`): keep title/caption; replace the 3-way `wk-seg` with 7 buttons — container gets `wk-seg wk-segWrap` (CSS: `flex-wrap: wrap` at mobile, single row ≥768). Right side additions:
```tsx
<span className="wk-fresh" title={data ? new Date(data.range.to).toISOString() : undefined}>
  {freshLabel}
</span>
<a className="wk-btn wk-btnGhost" href={`/api/creator/analytics/export?range=${rangeId}`}>
  <Download size={14} aria-hidden /> CSV
</a>
```
   `freshLabel` = from `data.meta.freshness` (null → "No activity yet"): compute relative ("just now" <2min, "Xm ago", "Xh ago", "Xd ago") with a small `fmtAgo(iso)` helper; stale >24h append " — data may still be arriving"? Keep simple: show relative time only.
4. KPI grid — 15 KPIs in `wk-kpis` (CSS grid auto-fit min 150px → wraps):
```tsx
type KpiDef = { key: string; label: string; value: number | string; delta?: DeltaState; hint?: string };
type DeltaState = { pct: number | null; dir: "up" | "down" | "flat" | "new" };
```
   - Build via a `deltaOf(now, prev)` helper mirroring `deriveAnalytics`'s delta rules (or read `data.deltas[key]` — **prefer reading the server-derived `deltas` map**: single source, already tested).
   - KPI list (label → payload value):
     Views (deltas.views), Unique viewers, Watch time (format `fmtWatch`: <60m → "34m", else "2h 05m"; delta.watchSec), Avg watch time (`{n}s`), Completion (`{completionPct}%`), Engagements, Engagement rate (`{x}%`), Product opens, Product impressions (hint "counted since tracking launch" when 0), Product CTR (`{x}%` or `—` when impressions 0), Store clicks, Follows, Profile visits, Videos published, Quota used (`{quota.used}/{quota.limit}` — no delta), Quota remaining (`{quota.remaining}` — no delta).
   - Render (existing `wk-kpi` classes + delta span):
```tsx
<div key={kpi.label} className="wk-kpi">
  <div className="wk-kpiLabel">{kpi.icon}{kpi.label}</div>
  <div className="wk-kpiVal">{kpi.value}</div>
  {kpi.delta && (
    <div className={`wk-kpiDelta wk-d-${kpi.delta.dir}`}>
      {kpi.delta.dir === "new" ? <span>New</span> : (
        <>
          {kpi.delta.dir === "up" ? <ArrowUpRight size={12} aria-hidden />
            : kpi.delta.dir === "down" ? <ArrowDownRight size={12} aria-hidden /> : null}
          <span>{kpi.delta.pct === null ? "—" : `${Math.abs(kpi.delta.pct)}%`}</span>
        </>
      )}
      <span className="wk-dVs">vs prev</span>
    </div>
  )}
</div>
```
   - CSS `wk-d-up { color: var(--success, #3DDC84) }` — **check existing semantic tokens**: grep workspace.css/settings.css for an existing up/down/green/red token pair used by other deltas (billing redesign added something?) and REUSE; if none, use `var(--text-2)` for flat and the like-pink `#FE2C55` for down?? **Taste call:** greys for flat, one green for up, the locked like-red for down would introduce a non-locked color. Resolution: check `src/design-system/colors.ts` for existing semantic success/danger tokens; if present use them; if absent use `--text-2` up arrow opacity variant... Final call in code: use existing tokens only (grep first), flag in summary.
5. **Props threading (T17 merged here):** `CreatorWorkspaceClient.tsx` line 230 → `<WorkspaceAnalytics quota={quota} subscription={subscription} />`; component props:
```ts
type Props = { quota: { used: number; limit: number; remaining: number }; subscription: { plan: string; status: string } };
```
   (passed through to Account health in T16).
6. **Verify:** typecheck; browser screenshot: dashboard loads with 15 KPIs, 7 ranges, CSV link, freshness label; switching range refetches (network shows `range=d7`).

### T16. Chart switcher + day detail; funnel; engagement; products; discovery; retention/top; audience; insights; account health; definitions

**File:** `WorkspaceAnalytics.tsx` (sections appended in order after the KPI band), CSS in `workspace.css`.

**Chart (replace the views-only chart):**
```ts
const CHART_METRICS = [
  { key: "views", label: "Views" },
  { key: "watchSec", label: "Watch time" },
  { key: "engagements", label: "Engagements" },
  { key: "saves", label: "Saves" },
  { key: "shares", label: "Shares" },
  { key: "productOpens", label: "Product opens" },
  { key: "storeClicks", label: "Store clicks" },
  { key: "follows", label: "Follows" },
] as const;
const [metric, setMetric] = useState<(typeof CHART_METRICS)[number]["key"]>("views");
const [daySel, setDaySel] = useState<string | null>(null);
```
- `series` generalizes the existing IST fill: `const map = new Map(data.daily.map(d => [d.day, d])); out.push({ day: key, ...empty metrics..., ...(map.get(key) ?? {}) })` — keep the fill loop, store whole row.
- Bars: `height = max > 0 ? (row[metric] / max) * 100 : 0` (existing pattern); keep gridlines + xrow labels.
- **Click-a-bar detail:** bars become `<button className="wk-barBtn" aria-label={...}>` (button wrapper, existing `wk-bars > wk-bar` structure → wrap each bar div in a button or make the bar itself a button; CSS: reset border/bg, focus ring). On click `setDaySel(row.day)`; below chart render:
```tsx
{selectedRow && (
  <div className="wk-dayDetail" role="status">
    <span className="wk-dayDetailTitle">{shortDay(selectedRow.day)}</span>
    {CHART_METRICS.map(m => (
      <span key={m.key} className="wk-dayDetailItem">
        <span className="wk-dayDetailLabel">{m.label}</span>
        <span className="wk-dayDetailVal">{m.key === "watchSec" ? fmtWatch(selectedRow[m.key]) : fmt(selectedRow[m.key])}</span>
      </span>
    ))}
    <button className="wk-dayDetailClose" onClick={() => setDaySel(null)} aria-label="Close day detail"><X size={14} /></button>
  </div>
)}
```
- Summary strip: Total (fmt + metric label), Per day, Best day — values formatted per metric (`watchSec` → fmtWatch).
- Metric segmented control above chart: reuse `wk-seg wk-segSm` pattern (8 items → `flex-wrap`).

**Funnel** (new panel, after chart):
```tsx
<section className="wk-panel" aria-label="Conversion funnel">
  <div className="wk-secHead"><h3 className="wk-secTitle">From view to click</h3>
    <span className="wk-secMeta">{rangeLabel}</span></div>
  {data.funnel.views === 0 ? <InlineEmpty ... /> : (
    <div className="wk-funnel">
      {steps.map(s => (
        <div key={s.label} className="wk-funnelStep">
          <span className="wk-funnelLabel">{s.label}</span>
          <div className="wk-funnelTrack"><div className="wk-funnelFill" style={{ width: `${widthPct}%` }} /></div>
          <span className="wk-funnelVal">{fmt(s.value)}</span>
          {s.rate !== null && <span className="wk-funnelRate">{s.rate}% of previous</span>}
        </div>
      ))}
    </div>)}
</section>
```
steps = Views → Engagements → Product opens → Store clicks (from `data.funnel`).

**Engagement row:** keep `wk-eng`, cells = Likes, Comments, Saves, Shares each with rate sub-line `{rate}% of views` (`derive`: likeRate etc. computed client-side: `pctOf(v, views)` helper with 0-guard).

**Products table:**
```tsx
<div className="wk-table" role="table">
  header: Product | Impressions | Opens | Store clicks | CTR
  rows from data.products (sorted storeClicks desc)
</div>
```
CTR per row = `impressions > 0 ? round(100*clicks/impressions,1) + "%" : "—"` (product CTR = store clicks ÷ impressions). Zero rows → InlineEmpty "No products attached yet — add products to a video to see how often shoppers tap through."

**Discovery panel:** two stacked lists inside one panel — `wk-src` sources (existing) + `wk-src` shareChannels ("Shared via": `CHANNEL_LABELS = { device: "Device share sheet", copy: "Copy link", unknown: "Unclassified" }`; unknown key → raw string). Both threshold-grouped server-side.

**Retention & Top videos:** keep `wk-list`; add metric switcher (`wk-seg wk-segSm`): Views, Watch time, Completion, Saves, Product CTR, Store clicks. Sort by selected metric desc (top is already views-sorted; re-sort client-side with metric getter map). Row value formats per metric. Completion shows `{completionPct}%`. Rows link to drilldown: `href={`/settings/media/${v.videoId}/analytics`}` (confirm exact route shape by globbing `src/app/(main)/settings/media/**` at implementation — the existing per-video analytics page path — NOT `/video/`). Above list: creator completion summary line (`data.completion.current` → "X% of viewers reach 90% (Y viewers)").

**Audience panel:**
- New vs returning: two `wk-audBar`s (`newViewers`, `returningViewers`) with counts + % of `uniqueViewers`.
- Followers gained (`target.follows`) + delta; Profile visits (`target.profileVisits`) + delta.
- Mini-funnel line: `{profileToFollowRate}% of profile visitors follow`.

**Insights strip:** `data.insights.length > 0` → panel with `wk-insight` items (tone class `wk-insUp/wk-insDown`), Lucide `Lightbulb`… **no** — icons: monochrome Lucide (`TrendingUp`/`TrendingDown` per tone, `minus` neutral). Never render placeholder insights (empty → skip panel entirely).

**Account health panel:** from props:
```
Plan: {subscription.plan} ({subscription.status}) · Quota {quota.used}/{quota.limit} used,
{quota.remaining} left · resets monthly · [Manage plan → /settings/billing] [View uploads → /creator/uploads? — check existing workspace links; reuse whatever Overview uses]
```
If `quota.remaining === 0` add sentence (mirror CreatorWorkspaceClient line 157 copy).

**Definitions panel (last):** `<details className="wk-defs"><summary>Metric definitions</summary>…` static rows:
- View — one per signed-in viewer session per video (feed slide ≥60% visible, or video page load); anonymous views counted, not unique viewers.
- Unique viewer — distinct signed-in account that viewed; excludes anonymous.
- Watch time — summed 10-second playback heartbeats while a video is actively playing.
- Avg watch time — watch time ÷ unique viewers.
- Completion — % of viewers who reached 90% of the video (in this period).
- Engagement — likes + comments + saves + shares.
- Engagement rate — engagements ÷ views.
- Product impression — a product card was visible in the dock/rail.
- Product open — a shopper opened the product card/sheet.
- Product CTR — store clicks ÷ product impressions.
- Store clicks — outbound taps that open the store/website.
- Profile visit — someone opened your profile page (your own visits excluded).
- Data starts **28 Sep 2026** — earlier history was not tracked; new metrics (watch time, impressions, profile visits, follows-by-period) fill in from this date forward.

**States:** keep existing loading skeleton (grow heights for more sections), error state, and add `InlineEmpty` helper component reused across sections:
```tsx
function InlineEmpty({ title, body }: { title: string; body: string }) {
  return (
    <div className="wk-state wk-stateInline">
      <BarChart3 size={26} className="wk-stateIcon" aria-hidden />
      <p className="wk-stateTitle">{title}</p>
      <p className="wk-stateText">{body}</p>
    </div>
  );
}
```
Honest zero-copy per section (no "coming soon" lies): e.g. sources → "No views recorded in this period."; products → the copy above; impressions KPI 0 → hint under value "counted since 28 Sep 2026".

### T17. `workspace.css` additions (additive `wk-*` only)

New classes: `wk-segWrap` (flex-wrap), `wk-fresh`, `wk-btnGhost`, `wk-d-up|wk-d-down|wk-d-flat|wk-d-new`, `wk-dVs`, `wk-dayDetail*` (grid of metric chips + close), `wk-funnel*` (step row: label | track | value | rate; fill widths), `wk-table*` (grid rows; horizontal scroll <600px via `overflow-x:auto` wrapper), `wk-audBar*`, `wk-insight*`, `wk-defs*` (details/summary styling + dl grid), `wk-barBtn` (button reset + `:focus-visible` ring using the existing focus token from workspace.css).
- Mirror existing patterns (padding scale from `wk-panel`, radius `var(--rmd)`/12px, borders `var(--border-1)` — copy the exact tokens already used in `wk-src`/`wk-tv` rows; do NOT invent new colors).
- Gate: `npm run verify:css` must pass; manual raw-hex scan of the file (untracked ⇒ `verify:tokens` won't catch it) — search for `#[0-9a-fA-F]` and `rgb(` in workspace.css additions; only allowed if matching an existing literal already in that file.

---

## Milestone 5 — Per-video drilldown extension

### T18. `VideoAnalyticsView.tsx`

1. First: `read` the file + its route page (`glob src/app/(main)/settings/media/**/analytics/*`) to map the existing layout and its fetch (`/api/creator/videos/[id]/analytics` — response shape grew via T9).
2. Add sections following its existing style (do NOT restructure): **Traffic sources** (server threshold-gate: apply `groupRareByKey` server-side in the route for the video response too — add there: threshold sources + shareChannels before responding), **Share channels**, **Funnel** (views → engagements → product opens → store clicks), **Watch time** (watchSec + avgWatchSec), **Imressions + CTR** (impressions, storeClicks, ctr), **Compared to your average** (`vsAverage`: rows Views / Save rate / Store CTR — this video vs creator avg with delta bars using the same track/fill pattern).
3. Empty states via its existing empty pattern (inspect first; reuse).

---

## Milestone 6 — QA, gates, handoff

### T19. Static gates
`npm run typecheck && npm run lint && npm run verify:css && npm run verify:illustrations && npm run test`
- `verify:tokens` too (knowing it skips untracked CSS — pair with the manual hex scan from T17).
- Fix everything before proceeding. (`npm run typecheck:all` optional — admin app untouched by this plan.)

### T20. Live E2E (browser against :3000, e2e billing creator session)
1. Feed session: watch 2 videos ~15s each, swipe, like/save/share, open product dock, tap pager, open profile of another creator, open `/video/<id>` and watch 20s.
2. Network: `/api/events/batch` → 204s; no console errors.
3. SQL (via MCP, read-only): recent rows — `select event_type, count(*) from interaction_events where created_at > now() - interval '10 minutes' group by 1;` expect new types present; `watch_progress.seconds_watched > 0`; heartbeat `progress` rows with `meta->>'sec'`.
4. Dashboard: reload analytics tab → new sections populated with REAL numbers (views/watch time/completion/sources/products), deltas present, range switch works, day-click detail works, CSV downloads and opens in Excel-compatible form.
5. Trigger-based counter: after a `store_click` event (tap Shop on desktop rail or product sheet), `select "clickCount" from "ProductLink" where id = ...` increments.
6. Screenshots for the final summary (KPI band, chart, funnel, products, audience, definitions; drilldown page).
7. Honest-data check: no KPI shows a value the data can't support (CTR `—` with 0 impressions, insights absent when thresholds unmet, categories absent when <5).

### T21. Visual gate
1. **Stop the :3000 dev server first** (suite shares `.next` — dual-server contention caused the last two runs' flakes). `Stop` shell `sh_0e7fa208a001XgqlKe0nI1Aty4` (verify id first with tabs/sessions if stale).
2. `npm run test:visual` → expect **10/10, ZERO snapshot updates** (suite = 5 static auth routes; none are in this diff... billing redesign didn't touch them either — any diff = regression, fix code, never `:update`).
3. Restart dev server: `npm run dev` (background), confirm :3000 healthy.

### T22. Production build
Copy repo to `C:\Users\venug\AppData\Local\Temp\opencode\buildcheck` (OneDrive `.next` EINVAL workaround — proven approach; use `robocopy /MIR` excluding `.next`, `node_modules` then `npm i --omit=optional`? — **use the previously proven method**: copy with node_modules included if fast, else robocopy `/XD .next node_modules` + fresh `npm ci` in temp), run `npm run build`. Fix any failure (route segment errors, `use client` violations in new code).

### T23. Final summary (one message, user calls rework)
Include: what shipped (per milestone), data caveats (new metrics accumulate from deploy date; anonymous watch time not credited; impressions/CTR begin at zero), taste calls (delta color tokens chosen, chart metric set, 720px workspace width inherited from redesign), permissions/pending (Resend key for Job 6, ALL commits still unheld — awaiting instruction, websearch outage, admin creds, test-data state), verification evidence (gate outputs, screenshots), and anything flagged en route (skill fallbacks, dual-server `.next` lesson).

## Risks & mitigations
- **RPC SQL size/bugs:** RPC returns raw counts only; derived logic tested in vitest; verify via API (T13/T20) since MCP SQL can't impersonate `auth.uid()`.
- **plpgsql cast errors** from client meta: sanitized at write (progress) / digits-guarded reads; regex guards written into 0006/0007.
- **Over-counting views:** heartbeats are `progress` (never `view`); view events remain once-per-session (`viewedRef`, sessionStorage guards). `increment_views_batch` still fires only on `view` (route line 104/119).
- **Impression gating:** requires `active`/rail-video identity + sessionStorage dedupe; if FeedDesktopSide receives non-active video, gate breaks — T5 tells you to grep the caller.
- **PostgREST overload ambiguity:** old `get_creator_analytics(integer)` explicitly dropped in 0007.
- **Scope creep guard:** excluded from spec (revenue, demographics, AI text, XLSX, email reports, >90d) must NOT appear anywhere in the UI.
- **Follow attribution requires T2's `meta.videoId`** — without it `followsGained` per video stays 0 (creator-level follows still work via target_id).

## Order of execution
T1→T6 (client tracking) → T7 (0006) → T8+T9 (0007, one show+apply) → T10→T14 (lib+API, test-first) → T15→T17 (dashboard+CSS) → T18 (drilldown) → T19→T23 (gates + QA + summary).


