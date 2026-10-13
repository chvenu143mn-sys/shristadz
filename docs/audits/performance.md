# Performance audit — Getnayi (main app `src/` + admin `apps/admin/src`)

Scope: source-only read. Excluded: `node_modules`, `.next`, `dist`, `build`, `graphify-out`, `.agents`, `visual/`.
Context read first: `AGENTS.md`, `.superpowers/sdd/2026-10-08-perf-hygiene/progress.md` (SP2 ledger, CLOSED 2026-10-08). Nothing listed as FIXED/WAIVED there is re-reported as a finding; where SP2 logged an item as *accepted/deferred* I say so inline.

---

## Server / data layer

### [PERF-001] `products/[id]/dupes` runs up to 61 sequential RPC round-trips per request (classic N+1)
- **Severity:** high
- **Status:** fixed - remediated on branch remediation/audit-2026-10-11; full gate green (typecheck, lint, verify:css, verify:illustrations, verify:tokens, verify:lib-fork, test:visual 12/12 with zero baseline updates, root + admin production builds).
- **Location:** `src/app/api/products/[id]/dupes/route.ts:52-90`
- **What:** candidate products are fetched once with `.limit(60)` (line 58), then each one is visibility-checked in a serial loop:
  ```ts
  const visibleCandidates = [];
  for (const r of candidates ?? []) {
    const vidId = r.videoId;
    if (!vidId) continue;
    const { data: vVisible } = await supabase.rpc("video_visibility_ok", { p_video_id: vidId });
    if (vVisible) visibleCandidates.push(r);
  }
  ```
  Plus a 62nd serial `video_visibility_ok` for the base video at line 69.
- **Why it matters:** 60 PostgREST HTTP round-trips, strictly sequential, in the response path of a public product page. At ~40-80 ms RTT to Supabase this is a 2.5-5 s TTFB for the "cheaper alternatives" panel. SP2's Agent A API sweep covered 19 main-app routes and missed this file entirely.
- **Fix:** one batched SQL function (`video_visibility_ok_many(p_video_ids uuid[])`) returning a set of visible ids, called once; or drop the per-row RPC and let RLS/`Video.status` + a single `in("id", ids)` fetch do the filter. Failing that, at minimum `Promise.all` the loop into bounded chunks of 10.

### [PERF-002] `products/[id]/clicks` — 3 sequential DB round-trips, two of which re-read the same row
- **Severity:** medium
- **Status:** fixed - remediated on branch remediation/audit-2026-10-11; full gate green (typecheck, lint, verify:css, verify:illustrations, verify:tokens, verify:lib-fork, test:visual 12/12 with zero baseline updates, root + admin production builds).
- **Location:** `src/app/api/products/[id]/clicks/route.ts:20-53`
- **What:**
  ```ts
  const { data: current } = await supabase.from("ProductLink").select("id, videoId").eq("id", id).maybeSingle();  // :20
  ...
  const { data: visible } = await supabase.rpc("video_visibility_ok", { p_video_id: current.videoId });        // :36
  const { data } = await supabase.from("ProductLink").select("clickCount").eq("id", id).maybeSingle();        // :43
  ```
  Queries at :20 and :43 hit the **same `ProductLink` row by the same `id`**; only `videoId` is needed from the first.
- **Why it matters:** this route fires once per active feed slide's product dock (SP2 Task 22 pinned "exactly 1 `/clicks` per active slide") plus once per product sheet open. Each open currently costs 3 serial network RTTs where 2 would do (select `id, videoId, clickCount` once, then the visibility RPC).
- **Fix:** widen line 29's select to `"id, videoId, clickCount"` and delete the third query entirely. Cuts one round-trip off a hot, user-triggered route.

### [PERF-003] `getRemainingVideoQuota` re-reads the subscription row that the caller already read (3 call sites)
- **Severity:** medium
- **Status:** fixed - remediated on branch remediation/audit-2026-10-11; full gate green (typecheck, lint, verify:css, verify:illustrations, verify:tokens, verify:lib-fork, test:visual 12/12 with zero baseline updates, root + admin production builds).
- **Location:** `src/app/api/billing/status/route.ts:34-37`, `src/app/(main)/settings/billing/page.tsx:46-49`, `src/app/(main)/creator/workspace/page.tsx:28-31`, `src/lib/entitlements.ts:74`
- **What:** every site does the same pair:
  ```ts
  const [subscription, quota] = await Promise.all([
    getSubscription(user.id),
    getRemainingVideoQuota(user.id),   // no subscription arg
  ]);
  ```
  and `getRemainingVideoQuota` starts with `const sub = subscription ?? (await getSubscription(userId));` (entitlements.ts:74).
- **Why it matters:** 2 identical service-role `User` selects (`plan, planStatus, planStartedAt, planRenewsAt, planRef`) fired **concurrently** on every `/api/billing/status` call and on the SSR render of `/settings/billing` and `/creator/workspace`. This is exactly the class SP2 fixed as PERF-009 in `src/lib/flow/server.ts` (2-arg variant) — it was not applied to these three sites.
- **Fix:** pass the already-resolved `subscription` as the 2nd arg (`getRemainingVideoQuota(user.id, subscription)`), as `src/app/(main)/settings/page.tsx:19` already does correctly.

### [PERF-004] Every `(main)` request issues `supabase.auth.getUser()` twice (GoTrue RTT ×2)
- **Severity:** medium
- **Status:** fixed - remediated on branch remediation/audit-2026-10-11; full gate green (typecheck, lint, verify:css, verify:illustrations, verify:tokens, verify:lib-fork, test:visual 12/12 with zero baseline updates, root + admin production builds).
- **Location:** `src/lib/flow/server.ts:105` (inside `getFlowState`), `src/lib/session.ts:29-38` (`getCurrentUser`), `src/app/(main)/layout.tsx:21` + `src/lib/routes.ts:14`
- **What:** `getFlowState` is `cache()`-wrapped independently of `getCurrentUser`, and each performs its own `auth.getUser()`:
  ```ts
  // flow/server.ts:105
  const { data, error } = await withTimeout(supabase.auth.getUser(), AUTH_TIMEOUT_MS, "auth.getUser");
  // session.ts:35-38
  const [{ data: authData, error: authErr }, { data, error }] = await Promise.all([
    sb.auth.getUser(),
    sb.rpc("get_my_auth_profile"),
  ]);
  ```
  `enforceFlow()` runs in `(main)/layout.tsx:21`; `requireAuthOrRedirect()` (`getCurrentUser()`) runs in `settings/layout.tsx:6`, `saved/layout.tsx:6`, `profile/layout.tsx:6`, `upload/layout.tsx:8`. React `cache()` dedupes per-function, not across the two, so both fire.
- **Why it matters:** one extra GoTrue `GET /auth/v1/user` network RTT on the critical path of every authenticated `(main)` page load. SP2 fixed precisely this pattern on `/settings/security` only (PERF-UI-011, "second unconditional `supabase.auth.getUser()`"); it remains everywhere else.
- **Fix:** export the resolved id/token from `getFlowState` and have `getCurrentUser` accept an optional `userId` hint, or have `getFlowState` return the `get_my_auth_profile` row and pass it into the layout as a prop. Note `getCurrentUser` already exposes an additive `user.auth` marker (session.ts:21) that the settings/security fix relies on — reuse it.

### [PERF-005] `/settings` serialises 5 independent DB reads into 5 sequential phases
- **Severity:** medium
- **Status:** fixed - remediated on branch remediation/audit-2026-10-11; full gate green (typecheck, lint, verify:css, verify:illustrations, verify:tokens, verify:lib-fork, test:visual 12/12 with zero baseline updates, root + admin production builds).
- **Location:** `src/app/(main)/settings/page.tsx:15-22`
- **What:**
  ```ts
  const { data: blocks } = await supabase.rpc("get_my_blocked_users");   // :15
  const subscription = await getSubscription(user.id);                  // :18
  const quota = await getRemainingVideoQuota(user.id, subscription);     // :19  (depends on :18)
  const paths = await getAccountPaths(user.id);                         // :21
  const capability = await hasCreatorCapability(user.id, paths.role);    // :22  (depends on :21)
  ```
- **Why it matters:** 5 sequential await phases where 2 suffice — `get_my_blocked_users`, `getSubscription` and `getAccountPaths` are mutually independent (phase 1), and `getRemainingVideoQuota` + `hasCreatorCapability` are mutually independent (phase 2). At ~50-100 ms per PostgREST RTT that is ~150-250 ms of avoidable serial TTFB on the page SP2 measured at 195 ms total.
- **Fix:** `const [blocks, subscription, paths] = await Promise.all([...])`, then `const [quota, capability] = await Promise.all([...])`.

### [PERF-006] `/api/search` fetch window grows linearly with page number (O(n²) deep pagination)
- **Severity:** medium
- **Status:** fixed - remediated on branch remediation/audit-2026-10-11; full gate green (typecheck, lint, verify:css, verify:illustrations, verify:tokens, verify:lib-fork, test:visual 12/12 with zero baseline updates, root + admin production builds).
- **Location:** `src/app/api/search/route.ts:62-88`
- **What:**
  ```ts
  const fetchLimit = limit + offset + 1;                  // :62
  const { data, error } = await supabase.rpc("search_all", { ..., p_limit: fetchLimit, ... });
  ...
  for (const [key, arr] of Object.entries(result)) {
    const list = Array.isArray(arr) ? arr : [];
    sliced[key] = list.slice(offset, offset + limit);     // :86  throws away everything before offset
  }
  ```
  `clampLimit` defaults to 20 (`src/lib/validate.ts:7`), so page *N* asks Postgres for `20N+1` rows **per result type** and returns 20.
- **Why it matters:** page 20 fetches 401 rows per type (`videos`, `products`, `creators`, `brands`, `categories`, `hashtags` → up to ~2400 rows) through PostgREST, into a `cachedJson` blob, only to slice 20 per type. Total rows fetched across a full 20-page crawl is O(n²) ≈ 20× the necessary volume. The cache key includes `page` (line 45), so each deep page also becomes its own ~2 MB Redis entry.
- **Fix:** `search_all` already accepts `p_cursor` (passed as `null` at line 69) — use it for keyset pagination like every other list route, instead of re-fetching the prefix.

### [PERF-007] Upload gate reads `UsageCounter` it discards and re-reads the plan row
- **Severity:** medium
- **Status:** fixed - remediated on branch remediation/audit-2026-10-11; full gate green (typecheck, lint, verify:css, verify:illustrations, verify:tokens, verify:lib-fork, test:visual 12/12 with zero baseline updates, root + admin production builds).
- **Location:** `src/lib/entitlements.ts:100-109`, `src/lib/entitlements.ts:194-249`
- **What:** `reserveVideoUpload` calls the full quota chain but only destructures `limit`:
  ```ts
  export async function reserveVideoUpload(userId: string): Promise<boolean> {
    const { limit } = await getRemainingVideoQuota(userId);   // :101  — only `limit` is used
    const admin = createAdminClient();
    const { data } = await admin.rpc("reserve_video_upload", { p_user_id: userId, p_limit: limit });
  ```
  and `getRemainingVideoQuota` (`:74-84`) issues both a `User` select and a `UsageCounter` select. Then `gateVideoUpload` calls `getRemainingVideoQuota(user.id)` a **second** time at `:248`, re-running the same `User` plan select.
- **Why it matters:** `POST /api/videos/create-upload` (`src/app/api/videos/create-upload/route.ts:169`) spends 6 sequential DB round-trips on the gate (AppSetting, User×2, UsageCounter×2, `reserve_video_upload`) where 4 would do — 2 of them are provably redundant reads. This is the creator's first-blocking-step path.
- **Fix:** give `reserveVideoUpload` a `limit` computed from `getSubscription` only (skip `UsageCounter`), and return the post-reservation counter from the same call chain instead of re-reading the plan row at `:248`.

### [PERF-008] `hasCreatorCapability` re-reads `User.role` even though the caller already has it
- **Severity:** low
- **Status:** fixed - remediated on branch remediation/audit-2026-10-11; full gate green (typecheck, lint, verify:css, verify:illustrations, verify:tokens, verify:lib-fork, test:visual 12/12 with zero baseline updates, root + admin production builds).
- **Location:** `src/lib/flow/server.ts:161`, `src/lib/entitlements.ts:149-156`
- **What:** `getFlowState` calls `hasCreatorCapability(authUserId)` with **no** `roleHint`, so:
  ```ts
  if (!roleHint) {
    const { data, error } = await admin.from("User").select("role").eq("id", userId).maybeSingle();
  ```
  fires — while `row!.role` from `get_my_flow_state` is already in scope 20 lines later (`:251`).
- **Why it matters:** one extra service-role query on every `(main)` request. (It runs in parallel with the other flow reads, so the TTFB cost is ~0 — the cost is one wasted query per page load.)
- **Fix:** pass the hint: `hasCreatorCapability(authUserId, row!.role)`. One-token change; the `roleHint` parameter already exists and `/settings/page.tsx:22` already uses it.

### [PERF-009] Admin `/api/intent` pulls 10,000 rows to render 50
- **Severity:** medium
- **Status:** fixed - remediated on branch remediation/audit-2026-10-11; full gate green (typecheck, lint, verify:css, verify:illustrations, verify:tokens, verify:lib-fork, test:visual 12/12 with zero baseline updates, root + admin production builds).
- **Location:** `apps/admin/src/app/api/intent/route.ts:34-38`, `:140`, `:200-211`
- **What:**
  ```ts
  const { data: events } = await admin
    .from("interaction_events")
    .select("video_id, event_type, product_link_id, viewer_id, created_at")
    .order("created_at", { ascending: false })
    .limit(5000);                                                  // :38
  ...
  admin.from("watch_progress").select("video_id, pct").in("video_id", sliceIds).limit(5000);  // :140
  ...
  rows.sort(...)                                                   // :200  aggregation + sort in JS
  const paged = rows.slice(offset, offset + limit);                // :211  limit defaults to 50
  ```
- **Why it matters:** the whole funnel (all counters, `totals`, CTR, open-rate) is aggregated in JS from the 5,000 most-recent events, then sorted, then **one 50-row page** is returned. `totals` is computed from the same truncated 5,000, so it is also wrong at scale. `viewer_id` is fetched and never used. Every page of the console table re-runs the identical 10,000-row download.
- **Fix:** one SQL statement — `SELECT video_id, event_type, count(*) ... GROUP BY 1,2` — plus a `GROUP BY video_id, avg(pct)` for watch time. 5,000 rows → ~200 aggregate rows; same numbers, ~50× less wire.

### [PERF-010] Admin `/api/analytics` downloads 50,000 event rows + every published video row
- **Severity:** medium
- **Status:** fixed - remediated on branch remediation/audit-2026-10-11; full gate green (typecheck, lint, verify:css, verify:illustrations, verify:tokens, verify:lib-fork, test:visual 12/12 with zero baseline updates, root + admin production builds).
- **Location:** `apps/admin/src/app/api/analytics/route.ts:19-30`, `:50-54`, `:60-67`
- **What:**
  ```ts
  admin.from("interaction_events").select("viewer_id, created_at").gte("created_at", startIso).limit(50_000),  // :27
  admin.from("Video").select("title, description, viewCount, likeCount, createdAt, category:Category(name)").eq("status","PUBLISHED").order("likeCount",…).limit(5),  // :28  OK
  admin.from("Video").select("categoryId, category:Category(name)").eq("status", "PUBLISHED"),  // :29  NO LIMIT
  ```
  Line 50 then builds 14 `Set<string>` of distinct viewers in JS; line 60 counts categories in JS from the unbounded row set.
- **Why it matters:** 50,000 rows (~2 MB JSON) pulled into a serverless function to compute `COUNT(DISTINCT viewer_id) per day` — a single SQL `GROUP BY`. Separately, **every** published Video row (unbounded) is downloaded to compute a category histogram that is 6 buckets wide.
- **Fix:** two aggregate RPCs (`dau_by_day`, `category_share`). The unbounded `Video` select at :29 must get a `.limit()` or become an aggregate regardless.

### [PERF-011] Admin `/api/brand-dashboard` pulls 20,000 events for 200 products
- **Severity:** medium
- **Status:** fixed - remediated on branch remediation/audit-2026-10-11; full gate green (typecheck, lint, verify:css, verify:illustrations, verify:tokens, verify:lib-fork, test:visual 12/12 with zero baseline updates, root + admin production builds).
- **Location:** `apps/admin/src/app/api/brand-dashboard/route.ts:33-46`
- **What:**
  ```ts
  const { data: events } = await admin
    .from("interaction_events")
    .select("product_link_id, event_type")
    .in("product_link_id", list.map((p) => p.id))
    .in("event_type", ["product_impression", "store_click", "coupon_copy"])
    .limit(20000);
  for (const ev of events ?? []) { if (ev.event_type === "product_impression") agg.impressions += 1; ... }
  ```
- **Why it matters:** three integer counters per product, computed by streaming up to 20,000 event rows through the function. The result set could never exceed 200 rows × 3 types = 600. ~800 KB of wire for 600 numbers.
- **Fix:** `SELECT product_link_id, event_type, count(*) FROM interaction_events WHERE ... GROUP BY 1,2`.

### [PERF-012] Admin `/api/counts` still downloads every published video to `SUM(viewCount)` (SP2 residual)
- **Severity:** medium
- **Status:** fixed - remediated on branch remediation/audit-2026-10-11; full gate green (typecheck, lint, verify:css, verify:illustrations, verify:tokens, verify:lib-fork, test:visual 12/12 with zero baseline updates, root + admin production builds).
- **Location:** `apps/admin/src/app/api/counts/route.ts:33`, `:51`
- **What:**
  ```ts
  admin.from("Video").select("viewCount").eq("status", "PUBLISHED"),   // :33  no limit
  ...
  const totalViews = (viewRows ?? []).reduce((sum, v) => sum + (v.viewCount ?? 0), 0);   // :51
  ```
  The other three sibling queries in the same `Promise.all` were correctly converted to `count:"exact", head:true` (`:28-31`) by SP2 PERF-011; this one was left as a full row download.
- **Why it matters:** the dashboard's single headline number costs one full table scan's worth of rows over HTTP on every load. At 10k published videos ≈ 300 KB per dashboard view, growing linearly.
- **Fix:** a `SELECT SUM(viewCount) FROM "Video" WHERE status='PUBLISHED'` RPC (the ledger's own PERF-011 fix design called for "SQL aggregates" — this one was missed).

### [PERF-013] Admin `/api/legal/pending` pulls 500 rows then filters/sorts/pages them in JS
- **Severity:** low
- **Status:** fixed - remediated on branch remediation/audit-2026-10-11; full gate green (typecheck, lint, verify:css, verify:illustrations, verify:tokens, verify:lib-fork, test:visual 12/12 with zero baseline updates, root + admin production builds).
- **Location:** `apps/admin/src/app/api/legal/pending/route.ts:18-23`, `:138-164`
- **What:** `.select(..., { count: "exact" }).eq("status","PENDING").order(...).limit(500)` then 3 hydration queries (`:56-63`, `:74-77`) and behaviour/search filters applied to the 500-row array in JS (`:138-159`) before `.slice(offset, offset+limit)` (`:164`).
- **Why it matters:** 500 rows × ~6 fields + up to 200 `User` rows (`:61` `userIds.slice(0,200)` — silently truncates) are shipped per page view to display 50. Filters and pagination belong in the `where`/`range`.
- **Fix:** push `behavior`/search into PostgREST `.or()`/`.ilike()` and use `.range(offset, offset+limit-1)`; keep the 500-row cap only for the stats block, behind a separate aggregate query.

### [PERF-014] Admin audit-log routes `select("*")` including both JSONB snapshots, 500 rows at a time
- **Severity:** low
- **Status:** fixed - remediated on branch remediation/audit-2026-10-11; full gate green (typecheck, lint, verify:css, verify:illustrations, verify:tokens, verify:lib-fork, test:visual 12/12 with zero baseline updates, root + admin production builds).
- **Location:** `apps/admin/src/app/api/audit-logs/route.ts:13-17` + `:42`, `apps/admin/src/app/api/reports/[id]/audit/route.ts:17-23` + `:43-44`
- **What:** `.from("admin_audit_log").select("*").limit(500)`. `before` and `after` are full JSONB snapshots of the mutated resource. The mapper at audit-logs `:42` uses `e.after ?? e.before ?? null` — so `before` is transferred for every row even when `after` is present (the common case).
- **Why it matters:** 500 audit rows × 2 JSONB blobs per page load. Audit snapshots on this app include whole user/video objects (`after: { title, body, sent, attempted, audience, batchId }`, `before: { status }` etc.), so payloads are not trivially small.
- **Fix:** explicit column list without `before`, plus a second targeted fetch for the ≤50 rows where `after IS NULL`. Apply the same to the report-audit variant.

### [PERF-015] Admin `getCurrentUser` reads the profile row twice, in two serial phases
- **Severity:** low
- **Status:** fixed - remediated on branch remediation/audit-2026-10-11; full gate green (typecheck, lint, verify:css, verify:illustrations, verify:tokens, verify:lib-fork, test:visual 12/12 with zero baseline updates, root + admin production builds).
- **Location:** `apps/admin/src/lib/session.ts:80-94`
- **What:**
  ```ts
  const [{ data: { user: authUser }, error: authErr }, { data, error }] = await Promise.all([
    supabase.auth.getUser(),
    supabase.rpc("get_my_auth_profile"),
  ]);
  if (data && data.length > 0) {
    const adminClient = createAdminClient();
    const { data: totpData } = await adminClient
      .from("User").select("totpEnabled, totpSecret").eq("id", authUser.id).maybeSingle();   // :90 — SECOND read of the same row
  ```
- **Why it matters:** every admin API route and every admin page pays 2 serial DB phases for one user, and the `User` row is fetched twice (once via RPC, once for 2 columns). `requireAdminOrResponse` wraps this for all 58 admin API handlers.
- **Fix:** drop `get_my_auth_profile` and do one service-role `User.select("id,email,name,username,image,isVerified,role,isAdmin,totpEnabled,totpSecret")` in the same `Promise.all` as `auth.getUser()` (the id is available from the decoded JWT). 2 parallel queries, 1 row read.

### [PERF-016] Admin broadcast enumerates the entire `User` table *before* checking the recipient cap
- **Severity:** medium
- **Status:** fixed - remediated on branch remediation/audit-2026-10-11; full gate green (typecheck, lint, verify:css, verify:illustrations, verify:tokens, verify:lib-fork, test:visual 12/12 with zero baseline updates, root + admin production builds).
- **Location:** `apps/admin/src/app/api/notifications/route.ts:109-129`
- **What:**
  ```ts
  const pageSize = 1000;
  for (let from = 0; ; from += pageSize) {
    const { data: page } = await admin.from("User").select("id").range(from, from + pageSize - 1);
    allIds.push(...(page ?? []).map((u) => u.id));
    if (!page || page.length < pageSize) break;
  }
  ids = [...new Set(allIds)];
  ...
  if (ids.length > MAX_BROADCAST_RECIPIENTS) return NextResponse.json({ error: `...limited to 100000...` }, { status: 400 });
  ```
- **Why it matters:** the cap check at :124 happens **after** the full paging loop. At `MAX_BROADCAST_RECIPIENTS = 100_000` users the loop is 100 sequential `User` page queries, ~100 network RTTs, and only then does it decide to 400. There is also no `.order()`, so the page boundaries are non-deterministic.
- **Fix:** `select("id", { count: "exact", head: true })` first; if `count > MAX_BROADCAST_RECIPIENTS` return 400 immediately. Add `.order("id")` for stable paging.

### [PERF-017] `/api/deals` passes an unclamped `limit`/`offset` straight into the RPC
- **Severity:** low
- **Status:** fixed - remediated on branch remediation/audit-2026-10-11; full gate green (typecheck, lint, verify:css, verify:illustrations, verify:tokens, verify:lib-fork, test:visual 12/12 with zero baseline updates, root + admin production builds).
- **Location:** `src/app/api/deals/route.ts:16-24`
- **What:**
  ```ts
  const limit = Number.parseInt(searchParams.get("limit") ?? "24", 10);
  const offset = Number.parseInt(searchParams.get("offset") ?? "0", 10);
  ...
  p_limit: Number.isFinite(limit) ? limit : 24,
  p_offset: Number.isFinite(offset) ? offset : 0,
  ```
  `Number.isFinite` rejects `NaN` but accepts `999999` and `-5`. Every sibling route uses `clampLimit` (`src/lib/validate.ts:7`).
- **Why it matters:** `?limit=100000` makes the RPC materialise 100k deal rows and JSON-serialise them into a response whose `Cache-Control` is `public, s-maxage=60` — one anonymous request can force a large DB read and then be cached at the edge for a minute.
- **Fix:** `const limit = clampLimit(searchParams.get("limit"), 48, 24); const offset = clampOffset(searchParams.get("offset"));` — both helpers already exist.

### [PERF-018] Admin edge proxy runs 2 serial DB round-trips on static asset requests
- **Severity:** low
- **Status:** fixed - remediated on branch remediation/audit-2026-10-11; full gate green (typecheck, lint, verify:css, verify:illustrations, verify:tokens, verify:lib-fork, test:visual 12/12 with zero baseline updates, root + admin production builds).
- **Location:** `apps/admin/src/proxy.ts:242-244` (matcher), `:190`, `:196-200`
- **What:** the matcher is `"/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)"` — it excludes only images and `_next/static`. So `/sw.js`, `/manifest.json`, `/robots.txt`, `/_next/static/chunks/app/*.woff2` etc. all reach `:190 supabase.auth.getUser()` then `:196 supabase.from("User").select("role, isAdmin, totpEnabled")` — two sequential network calls.
- **Why it matters:** the service worker is re-fetched by the browser on every SW update check and on every PWA activation; each fetch pays two serial Supabase RTTs before returning bytes it already has cached.
- **Fix:** extend the matcher to exclude `sw\\.js|manifest\\.json|robots\\.txt|\\.(?:css|js|woff2?|json|txt|ico)$` — none of those need an admin session.

### [PERF-019] CSP report-uri HMAC re-imports the key on every request
- **Severity:** low
- **Status:** fixed - remediated on branch remediation/audit-2026-10-11; full gate green (typecheck, lint, verify:css, verify:illustrations, verify:tokens, verify:lib-fork, test:visual 12/12 with zero baseline updates, root + admin production builds).
- **Location:** `src/middleware.ts:217-221`, called from `:230` via `:356`
- **What:** `cspTokenHmac` does `await crypto.subtle.importKey("raw", …)` then `sign`, on every single middleware invocation, including every `/api/*` fetch. The key material is a constant env var (`cspTokenKey()`, `:207-214`).
- **Why it matters:** `importKey` is a non-trivial WebCrypto operation repeated N times per page load (1 document + every client API call). Magnitude is unmeasured.
- **Fix:** memoize the imported `CryptoKey` in a module-level `let` keyed on the key string. **Measure first:** `console.time` around `cspTokenHmac` in a prod-like Edge run, or count how many times the middleware runs per navigation (it runs for every RSC navigation too, not just documents).

### [PERF-020] Creator analytics routes serialise 3 independent auth/entitlement reads
- **Severity:** low
- **Status:** fixed - remediated on branch remediation/audit-2026-10-11; full gate green (typecheck, lint, verify:css, verify:illustrations, verify:tokens, verify:lib-fork, test:visual 12/12 with zero baseline updates, root + admin production builds).
- **Location:** `src/app/api/creator/analytics/route.ts:10-23`, `src/app/api/creator/analytics/export/route.ts:11-24`, `src/app/api/creator/videos/[id]/analytics/route.ts:33-45`
- **What:** each route is `await rateLimit(...)` → `await supabase.auth.getUser()` → `await canViewAnalytics(user.id)` (which internally does a service-role `User` select via `getSubscription`). Three sequential network phases before any analytics work starts.
- **Why it matters:** `canViewAnalytics` re-reads the exact `User` plan row that `getFlowState` already resolved during the SSR render of `/creator/workspace` for the same page load. The rate-limit call is independent of the other two and could be `Promise.all`'d (this is the residual class SP2 PERF-004 explicitly logged as "55 cold sites accepted").
- **Fix:** `Promise.all([rateLimit(...), createClient()])` and resolve the entitlement from the `FlowState` already on the page rather than re-querying.

---

## Client / bundle

### [PERF-021] `feednext.css` (38.3 KB) ships to every `(main)` page, not just the feed
- **Severity:** high
- **Status:** fixed - remediated on branch remediation/audit-2026-10-11; full gate green (typecheck, lint, verify:css, verify:illustrations, verify:tokens, verify:lib-fork, test:visual 12/12 with zero baseline updates, root + admin production builds).
- **Location:** `src/components/navigation/BottomNav.tsx:9`, consumed by `src/app/(main)/layout.tsx:26`
- **What:** `BottomNav.tsx` exports both `SideNav` and `BottomNav` and statically imports the feed stylesheet:
  ```ts
  import "@/features/shell/shell.css";
  import "@/features/feednext/feednext.css";     // :9  — 38.3 KB
  import "@/features/native/native.css";
  ```
  `src/app/(main)/layout.tsx:26` renders `<SideNav />` on **every** authenticated page (`/settings`, `/activity`, `/profile`, `/saved`, `/upload`, `/brand/*`, `/creator/*`, `/deals`, …). `SideNav` (`:48-93`) only uses `sh-sidenav*` classes from `shell.css` — zero `fn-*` classes.
- **Why it matters:** a 38.3 KB feature stylesheet is in the render-blocking CSS of ~20 routes that never render a feed. It is 46% of the 83 KB of always-loaded CSS (globals 3.2 + tokens 2.1 + shell 9.2 + native 4.9 + legal 11.3 + ui 13.6 + pwa 1.1 + **feednext 38.3**). SP2's prod probe logged CSS at "15 KB" as a whole-chunk class and never attributed it.
- **Fix:** delete line 9. `src/app/feed/page.tsx:9` already imports the same file, and `src/app/page.tsx:3` renders `FeedPage`, so `/` and `/feed` are already covered. Move the import to `src/features/feednext/FeedNextClient/index.tsx` if any other entry point needs it.

### [PERF-022] `tldts` (123.5 KB minified) is statically imported into the client bundle of /feed, /saved, /u/[username]
- **Severity:** high
- **Status:** fixed - remediated on branch remediation/audit-2026-10-11; full gate green (typecheck, lint, verify:css, verify:illustrations, verify:tokens, verify:lib-fork, test:visual 12/12 with zero baseline updates, root + admin production builds).
- **Location:** `src/lib/product-url.ts:1`, reached via `src/features/feed/mappers.ts:3`, `src/features/feednext/components/ProductDock.tsx:6`, `src/features/feednext/FeedNextClient/index.tsx:21`, `src/app/(main)/saved/page.tsx:9`
- **What:** `import { parse } from "tldts";`. Measured on disk: `node_modules/tldts/dist/index.esm.min.js` = **123.5 KB** minified (plus `dist/data/trie.js` 135 KB raw source for the public-suffix list). `mappers.ts` is imported by `"use client"` files — `saved/page.tsx` is literally `"use client"` (`:1`) and imports `apiVideo` from `mappers.ts`, which imports `detectAffiliate` from `product-url.ts`.
- **Why it matters:** 123.5 KB of a public-suffix-list trie shipped to every feed/saved/profile client, to answer "is this one of 54 hard-coded marketplace domains" (`MARKETPLACE_DOMAINS`, `product-url.ts:72-125`) and "what is the registrable domain of this store link". The parsing work itself is trivially replaceable.
- **Fix:** `isKnownMarketplace` only needs an exact match against a 54-entry `Set` plus a `.myshopify.com` suffix test — both doable on `new URL().hostname` with zero dependency. `destinationDomain`/`parseStore` only need the registrable domain, which for the 54 known hosts (plus `*.myshopify.com`) is a two-label split. Keep `tldts` on the server path (upload validation) or drop it entirely behind a unit test that asserts identical verdicts on the existing corpus.

### [PERF-023] Feed downloads full-resolution posters for every video in an unbounded array
- **Severity:** high
- **Status:** fixed - remediated on branch remediation/audit-2026-10-11; full gate green (typecheck, lint, verify:css, verify:illustrations, verify:tokens, verify:lib-fork, test:visual 12/12 with zero baseline updates, root + admin production builds).
- **Location:** `src/features/feednext/FeedNextClient/parts/FeedSnap.tsx:92-104`, `src/features/feednext/components/VideoSlide.tsx:61-67`, `src/features/feed/FeedController.tsx:98-107`
- **What:** every slide in the `videos` array renders BOTH a CSS background and an `<img>` with no lazy loading:
  ```tsx
  <div className="fn-video-backdrop" style={{ backgroundImage: `url("${video.thumbnailUrl}")` }} aria-hidden />
  <img src={video.thumbnailUrl} alt="" className="fn-video" aria-hidden />   // :101 — no loading="lazy"
  ```
  The array is never trimmed: `loadMore` does `videos: [...prev.videos, ...fresh]` (FeedController `:103`) with no cap (SP2's F-PERF-003 ledgered "array NOT trimmed — windowing-only variant"). `thumbnailUrl` is the raw signed Bunny Stream thumbnail (`loadFeed.ts:35`, `signedStreamUrl(v.thumbnailUrl, 24*60*60)`) — never passed through `optimizedImageUrl`, and `NEXT_PUBLIC_BUNNY_STREAM_IMAGE_CDN` is empty per `AGENTS.md`, so no width/format transform is applied.
- **Why it matters:** a CSS `background-image` on a rendered element and an `<img>` without `loading="lazy"` are both eagerly fetched by the browser, for every element in the DOM, whether scrolled into view or not. At the documented 85 KB per Bunny thumbnail (`AGENTS.md` Bunny section), a 10-video first paint pulls **~850 KB of images** to show 1; a 30-video feed pulls ~2.5 MB. SP2 windowed the `VideoSlide` *composition* (k=2) but the outer shell + poster for all N slides remains eager.
- **Fix:** add `loading="lazy"` + `decoding="async"` to line 101 and drop the duplicate `fn-video-backdrop` background for the same URL (one fetch is deduplicated, but the second element is still a layout/paint cost), or — better — replace the per-slide poster with a single windowed poster for `liveIndex ± 1` and a flat `--fn-surface-2` fill beyond that. Also push the thumbnails through the Bunny pull zone with `width=480&format=webp`.

### [PERF-024] `/trending` eagerly loads ~26 raw-resolution images; the sibling `/discover` page does it correctly
- **Severity:** high
- **Status:** fixed - remediated on branch remediation/audit-2026-10-11; full gate green (typecheck, lint, verify:css, verify:illustrations, verify:tokens, verify:lib-fork, test:visual 12/12 with zero baseline updates, root + admin production builds).
- **Location:** `src/features/trending/TrendingNext.tsx:46, 65, 86, 105` vs `src/features/discover/DiscoverNext.tsx:64, 85, 95, 124, 165`
- **What:** `TrendingNext` renders bare `<img>` with no `loading`, no `width`/`height`, and no `optimizedImageUrl`:
  ```tsx
  <img src={v.posterUrl || v.thumbnailUrl} alt="" />          // :46   6 videos
  <img src={p.imageUrl} alt="" />                             // :65   4 products
  <img src={c.avatarUrl} alt="" />                            // :86   8 creators
  <img src={b.logoUrl} alt={b.name} />                        // :105  8 brands
  ```
  `DiscoverNext` — the sibling page built from the same `loadTrending` payload — wraps every one of the same asset classes in `<OptimizedImage src={optimizedImageUrl(..., { width: N })} />`, which defaults to `loading="lazy"` (`src/components/ui/OptimizedImage.tsx:46`).
- **Why it matters:** up to 26 images at native resolution, all fetched during first paint, where `/discover` fetches downscaled WebP lazily. `product.imageUrl` is a creator-supplied marketplace image which can be 1000×1000+; rendering it into a ~120 px card is a pure waste. SP2 never opened either file.
- **Fix:** port the `DiscoverNext` pattern — swap all four `<img>` for `<OptimizedImage src={optimizedImageUrl(x, { width, height, fit: "cover" })} width={…} height={…} />`. ~5 lines, byte-identical visual result.

### [PERF-025] `next/image` is not used anywhere; `images.remotePatterns` is dead config and there is no image optimisation at all
- **Severity:** medium
- **Status:** fixed - remediated on branch remediation/audit-2026-10-11; full gate green (typecheck, lint, verify:css, verify:illustrations, verify:tokens, verify:lib-fork, test:visual 12/12 with zero baseline updates, root + admin production builds).
- **Location:** `next.config.js:22-27`, `src/components/ui/OptimizedImage.tsx:37-38` (with `eslint-disable @next/next/no-img-element`), `src/app/layout.tsx:29`
- **What:** `grep -n "next/image" src/**/*.tsx` returns **zero** matches. Every image in the app is a raw `<img>`. `next.config.js` still declares:
  ```js
  images: { remotePatterns: [ { hostname: "*.b-cdn.net" }, { hostname: "*.supabase.co" } ] },
  ```
- **Why it matters:** (a) the `images` block configures an optimizer that is never invoked — misleading dead config; (b) no responsive `srcset`, no automatic `format: avif/webp`, no `Cache-Control` on `/_next/image` — all image weight is whatever the origin serves, at whatever resolution the URL implies; (c) `layout.tsx:29` `export const dynamic = "force-dynamic"` means Next's automatic image optimization is moot anyway, but the config implies otherwise.
- **Fix:** either delete the `images` block (honest) or, better, adopt `next/image` where signed-URL constraints allow. Independently: `next.config.js` has **no `poweredByHeader: false`**, so every response carries `X-Powered-By: Next.js` (byte overhead + version disclosure on ~40 resource types per page).

### [PERF-026] `motion/react` is statically imported by two components mounted in the root layout
- **Severity:** medium
- **Status:** fixed - remediated on branch remediation/audit-2026-10-11; full gate green (typecheck, lint, verify:css, verify:illustrations, verify:tokens, verify:lib-fork, test:visual 12/12 with zero baseline updates, root + admin production builds).
- **Location:** `src/components/pwa/PushPrompt.tsx:4`, `src/components/pwa/InstallPrompt.tsx:4`, mounted at `src/app/layout.tsx:198-199`
- **What:** both import `import { motion, AnimatePresence, useReducedMotion } from "motion/react"`, and `motion/dist/es/react.mjs` resolves to `import * as fm from 'framer-motion'; export * from 'framer-motion';` — a **namespace import of the whole barrel**. Both components render unconditionally in `<body>` on every route.
- **Why it matters:** the animation runtime is in the shared client chunk graph of every page, including `/login`, `/settings`, `/offline`. Note: SP2 explicitly logged this as **deferred, not fixed** — progress.md Task 20 log: *"motion-library cut DEFERRED with reasoning in Task 20 log"*. So it is an open item, not a closed one.
- **Fix:** `next/dynamic(() => import('./PushPrompt'), { ssr: false })` in the layout (same pattern SP2 used for hls.js), or drop to CSS transitions — `AnimatePresence` is only used for enter/exit fades.
- **Measure:** run `next build` and grep `.next/static/chunks` for the framer-motion feature bundle (`dist/cjs/feature-bundle-riC1cckV.js` is 62.4 KB minified on disk); report the emitted chunk size before/after the dynamic import.

### [PERF-027] Unread-count poll keeps firing in hidden tabs (the class SP2 fixed for deals but not here)
- **Severity:** medium
- **Status:** fixed - remediated on branch remediation/audit-2026-10-11; full gate green (typecheck, lint, verify:css, verify:illustrations, verify:tokens, verify:lib-fork, test:visual 12/12 with zero baseline updates, root + admin production builds).
- **Location:** `src/providers/unread-count-provider.tsx:57-59`
- **What:**
  ```ts
  const interval = setInterval(() => { if (!cancelled) void fetchCount(); }, 60_000);
  ```
  No `document.visibilityState` gate and no `visibilitychange` listener. `fetchCount` (`:25`) hits `/api/notifications/unread` with `cache: "no-store"` — a forced-uncached, rate-limited, `force-dynamic` request.
- **Why it matters:** 1 uncached API request per minute per open tab, forever, including tabs the user has backgrounded. A user with the PWA open overnight accrues ~480 requests; a rate-limited endpoint (30/min per IP is not the binding limit, but the Upstash consume is) burns request budget and adds server load for zero user-visible value. This is precisely the fix SP2 shipped for `DealsClient` (PERF-UI-010, "polling signature-gated + paused when hidden") — the provider was not given the same treatment.
- **Fix:** copy the `start()`/`stop()` + `visibilitychange` pattern verbatim from `src/features/deals/DealsClient.tsx:62-83` around the interval; also fire `fetchCount()` once on the `visible` transition.

### [PERF-028] `/saved` is a fully client-side page: skeleton LCP + one RTT after hydration
- **Severity:** medium
- **Status:** fixed - remediated on branch remediation/audit-2026-10-11; full gate green (typecheck, lint, verify:css, verify:illustrations, verify:tokens, verify:lib-fork, test:visual 12/12 with zero baseline updates, root + admin production builds).
- **Location:** `src/app/(main)/saved/page.tsx:1`, `:39-61`, `:92-94`
- **What:** the page file itself is `"use client"` (`:1`) and fetches everything in a mount effect:
  ```ts
  useEffect(() => { ... loadPage(null).then(json => setSaved(items.map(apiVideo))) ... }, [router, loadPage]);
  ```
  The SSR HTML therefore contains only `<SavedGridSkeleton />` (`:92-93`) until hydration completes and the request resolves.
- **Why it matters:** the page's LCP element is a skeleton for the whole duration of (JS parse + hydration) + (1 full API RTT). The server already has the viewer (`src/app/(main)/saved/layout.tsx:6` calls `requireAuthOrRedirect()`), so the list could be rendered server-side exactly the way `/feed` does it (`src/app/feed/page.tsx:71` → `initialVideos`). SP2's PERF-UI-008 fixed the *duplicate* profile fetch on `/u/[username]` but did not address the class: client-fetched list data behind a skeleton.
- **Fix:** convert `page.tsx` to a server component that reads `GET /api/saved`'s data source directly (or adds a `loadSaved()` server helper, mirroring `src/features/feed/loadFeed.ts`) and pass `initialVideos` + `initialNextCursor` to the existing client component, which keeps its cursor-based load-more.

### [PERF-029] `/u/[username]` video grid is client-fetched even though the server already resolved the profile
- **Severity:** medium
- **Status:** fixed - remediated on branch remediation/audit-2026-10-11; full gate green (typecheck, lint, verify:css, verify:illustrations, verify:tokens, verify:lib-fork, test:visual 12/12 with zero baseline updates, root + admin production builds).
- **Location:** `src/app/(main)/u/[username]/page.tsx:7-14`, `:65`, `src/app/(main)/u/[username]/ProfileClient.tsx:50-93`
- **What:** the page resolves the profile via `fetchProfileByUsername` (React-`cache`d) and passes it as `initialUser` (`:65`), but the video grid is fetched in a mount effect:
  ```ts
  if (initialId) { loadVideos(initialId); }   // ProfileClient:68-69 → GET /api/feed?creatorId=…
  ```
  The server render emits the 6-tile skeleton (`:107-113`).
- **Why it matters:** 1 uncached `/api/feed` round-trip after hydration for content the server could have fetched in parallel with `fetchProfileByUsername`. The page's grid — its only real content — cannot paint until then. (Tradeoff to weigh: SSR-ing it moves the cost to TTFB; the honest version is to fetch it server-side and stream, not to leave it client-only.)
- **Fix:** fetch the creator's videos in `page.tsx` with the same `loadFeed(params, …)` helper `/feed` uses and pass `initialVideos`, keeping the effect only for the no-`initialUser` fallback branch.

### [PERF-030] Feed subscribes to an unfiltered, platform-wide `Video` realtime channel
- **Severity:** medium
- **Status:** fixed - remediated on branch remediation/audit-2026-10-11; full gate green (typecheck, lint, verify:css, verify:illustrations, verify:tokens, verify:lib-fork, test:visual 12/12 with zero baseline updates, root + admin production builds).
- **Location:** `src/features/feednext/FeedNextClient/hooks/useFeedRuntime.ts:322-350`, `src/lib/realtime.ts:30-67`
- **What:**
  ```ts
  useLiveTable({ table: "Video", event: "*", onEvent: ({ eventType, new: row, old: oldRow }) => { ... } });
  ```
  No `filter`, so Postgres changes for **every** Video row in the database are pushed to every open feed tab: every INSERT, every UPDATE (including counter bumps), every DELETE. SP2 F-PERF-009 deleted the *duplicate* INSERT channel (2→1) but kept this unfiltered one; the ledger still describes the residual as "any publish anywhere → `checkFresh` → throttled-20s full refetch per open feed tab".
- **Why it matters:** `checkFresh` (`:276-290`) issues a **full `GET /api/feed`** (a `get_feed_videos` RPC returning up to 50 fully-formatted videos, including signed stream URLs for each) for a PUBLISHED INSERT — throttled to once per 20 s, but unbounded across tabs and across the platform's publish rate. On a platform with many creators publishing, every feed tab pulls a full feed payload at up to 3×/min per new publish.
- **Fix:** if the only signal needed is "a new PUBLISHED video exists", have the webhook/publish path set a cheap `realtime.broadcast` channel event (a single integer) instead of subscribing to `postgres_changes` on `Video`. Then `checkFresh` can compare a version integer before deciding to refetch.
- **Measure:** confirm `Video` is in the `supabase_realtime` publication and count `wss` frames per minute on `/feed` during a publish burst (Chrome DevTools Network → WS).

---

## CSS / assets

### [PERF-031] `legal.css` (11.3 KB) and `ui.css` (13.6 KB) reach every page through root-mounted components
- **Severity:** low
- **Status:** fixed - remediated on branch remediation/audit-2026-10-11; full gate green (typecheck, lint, verify:css, verify:illustrations, verify:tokens, verify:lib-fork, test:visual 12/12 with zero baseline updates, root + admin production builds).
- **Location:** `src/features/legal/PreferencesDialog.tsx:16`, `src/components/ui/Toast.tsx:6-7`, `src/components/pwa/InstallPrompt.tsx:8`, `src/components/pwa/PushPrompt.tsx:24`, `src/components/pwa/StuckUserDetector.tsx:7`
- **What:** `PreferencesDialog` is rendered by `ConsentProvider` (`src/providers/consent-provider.tsx:174`) which lives in the root `Providers` (`src/providers/index.tsx:16`), and `ToastProvider` is at `src/providers/index.tsx:13`. Both pull feature stylesheets into the shared chunk graph of every route.
- **Why it matters:** 24.9 KB of source CSS (≈30% of the always-loaded total after PERF-021 is fixed) for components that are hidden on almost every page — `ToastProvider` renders nothing until a toast fires; `PreferencesDialog` returns null unless consent is undecided.
- **Fix:** lower priority than PERF-021; the practical version is to fold the handful of rules those dialogs need (`lg-*`, toast) into a shared `ui.css` that already loads, and delete the feature-scoped imports.

### [PERF-032] Product/store images are rendered at 48–104 px from unoptimised source URLs
- **Severity:** low
- **Status:** fixed - remediated on branch remediation/audit-2026-10-11; full gate green (typecheck, lint, verify:css, verify:illustrations, verify:tokens, verify:lib-fork, test:visual 12/12 with zero baseline updates, root + admin production builds).
- **Location:** `src/features/feednext/components/ProductDock.tsx:95-100`, `src/features/feednext/components/FeedDesktopSide.tsx:100`, `src/features/feednext/components/ProductSheet.tsx:133`, `src/app/(main)/video/[id]/VideoPlayerClient/parts/PlayerContent.tsx:106`
- **What:**
  ```tsx
  const image = product.realImageUrl || product.imageUrl;          // ProductDock:95
  <img src={image} alt="" className="fn-product-img" width={48} height={48} loading="lazy" />
  ```
  No `optimizedImageUrl`. `realImageUrl` is a creator-supplied marketplace image (`isHttpsUrl`-validated only, `src/app/api/videos/route.ts:192-199`) that can be any size.
- **Why it matters:** a creator-supplied 1200×1200 marketplace photo is downloaded to paint a 48×48 dock chip. `loading="lazy"` is present here (good), but the bytes are still full-resolution. These are the images that DO get fetched on every feed slide.
- **Fix:** route them through `optimizedImageUrl(image, { width: 96, height: 96, fit: "cover" })` as `DiscoverNext.tsx:124` already does. Note this only works for the STORAGE pull zone (`NEXT_PUBLIC_BUNNY_STORAGE_IMAGE_CDN`); arbitrary marketplace hosts won't rewrite, so the fallback is an `<img>` with an explicit `srcSet`/proxy or accept it.

---

## Config

### [PERF-033] `next.config.js` is missing `poweredByHeader: false` and ships a dead `images` block
- **Severity:** info
- **Status:** fixed - remediated on branch remediation/audit-2026-10-11; full gate green (typecheck, lint, verify:css, verify:illustrations, verify:tokens, verify:lib-fork, test:visual 12/12 with zero baseline updates, root + admin production builds).
- **Location:** `next.config.js:20-27`
- **What:** the config object has `outputFileTracingRoot`, `images`, `env`, `headers`. No `poweredByHeader`, no `compress` (Next 15 defaults it on), no `reactStrictMode`, no `productionBrowserSourceMaps`. `images.remotePatterns` is unreachable because `next/image` is never imported (see PERF-025).
- **Why it matters:** `X-Powered-By: Next.js` on every response (~40 responses per page load per the SP2 probe) is ~22 bytes each and advertises the framework + version class. The dead `images` block misleads the next reader into thinking image optimization is configured.
- **Fix:** add `poweredByHeader: false`; delete the `images` block or adopt `next/image`.

### [PERF-034] `vercel.json` has no static-asset cache policy and no function/region config
- **Severity:** info
- **Status:** fixed - remediated on branch remediation/audit-2026-10-11; full gate green (typecheck, lint, verify:css, verify:illustrations, verify:tokens, verify:lib-fork, test:visual 12/12 with zero baseline updates, root + admin production builds).
- **Location:** `vercel.json:1-16`
- **What:** the file contains only `crons` (3 daily jobs, Hobby-compliant per `AGENTS.md`). No `headers`, no `regions`, no `functions` block.
- **Why it matters:** (a) No explicit `Cache-Control` for `/icons/*`, `/brand/*`, `/splash/*` or `manifest.json` — these fall back to Vercel defaults, which are usually fine for `public/` assets, so the ceiling is low; (b) no `regions` pin means functions run in the default region while Supabase (likely ap-south-1 for an India-targeted app per the Zoho `.in` datacenter notes in `AGENTS.md`) is elsewhere — every one of the ~13 sequential DB round-trips in PERF-004/PERF-005 pays cross-region RTT.
- **Fix:** add `{"source":"/manifest.webmanifest","headers":[{"key":"Cache-Control","value":"public, max-age=0, must-revalidate"}]}` and pin `regions: ["bom1"]` if Supabase is in Mumbai. **Validate first:** confirm the Supabase project region before pinning, or the change is a regression.

### [PERF-035] `middleware.ts` clones every request's headers and mints a per-request HMAC for static-ish navigations
- **Severity:** info
- **Status:** fixed - remediated on branch remediation/audit-2026-10-11; full gate green (typecheck, lint, verify:css, verify:illustrations, verify:tokens, verify:lib-fork, test:visual 12/12 with zero baseline updates, root + admin production builds).
- **Location:** `src/middleware.ts:335-358`
- **What:** every request pays `new Headers(request.headers)` (full copy) + `btoa(crypto.randomUUID())` nonce + `crypto.subtle.importKey` + `crypto.subtle.sign` before any routing decision, and the matcher (`:507-512`) excludes only `_next/static`, `_next/image`, `_next/data` and a handful of filenames — so RSC navigations, prefetches and every `/api/*` fetch all run it.
- **Why it matters:** small per invocation, but it multiplies by request count. SP2 PERF-UI-004 already hoisted the rate-limit/maintenance reads one tick earlier; the remaining crypto work is unmeasured.
- **Fix:** fold into PERF-019's memoisation (one `let importedKey`). Measure before touching anything else here — the middleware's ordering is load-bearing for the 429 gate (SP2 pinned "consume-before-passthrough intact").