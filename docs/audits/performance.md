# Performance audit â€” Getnayi (main app `src/` + admin `apps/admin/src`)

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

### [PERF-002] `products/[id]/clicks` â€” 3 sequential DB round-trips, two of which re-read the same row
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
- **Why it matters:** 2 identical service-role `User` selects (`plan, planStatus, planStartedAt, planRenewsAt, planRef`) fired **concurrently** on every `/api/billing/status` call and on the SSR render of `/settings/billing` and `/creator/workspace`. This is exactly the class SP2 fixed as PERF-009 in `src/lib/flow/server.ts` (2-arg variant) â€” it was not applied to these three sites.
- **Fix:** pass the already-resolved `subscription` as the 2nd arg (`getRemainingVideoQuota(user.id, subscription)`), as `src/app/(main)/settings/page.tsx:19` already does correctly.

### [PERF-004] Every `(main)` request issues `supabase.auth.getUser()` twice (GoTrue RTT Ã—2)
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
- **Fix:** export the resolved id/token from `getFlowState` and have `getCurrentUser` accept an optional `userId` hint, or have `getFlowState` return the `get_my_auth_profile` row and pass it into the layout as a prop. Note `getCurrentUser` already exposes an additive `user.auth` marker (session.ts:21) that the settings/security fix relies on â€” reuse it.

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
- **Why it matters:** 5 sequential await phases where 2 suffice â€” `get_my_blocked_users`, `getSubscription` and `getAccountPaths` are mutually independent (phase 1), and `getRemainingVideoQuota` + `hasCreatorCapability` are mutually independent (phase 2). At ~50-100 ms per PostgREST RTT that is ~150-250 ms of avoidable serial TTFB on the page SP2 measured at 195 ms total.
- **Fix:** `const [blocks, subscription, paths] = await Promise.all([...])`, then `const [quota, capability] = await Promise.all([...])`.

### [PERF-006] `/api/search` fetch window grows linearly with page number (O(nÂ²) deep pagination)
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
- **Why it matters:** page 20 fetches 401 rows per type (`videos`, `products`, `creators`, `brands`, `categories`, `hashtags` â†’ up to ~2400 rows) through PostgREST, into a `cachedJson` blob, only to slice 20 per type. Total rows fetched across a full 20-page crawl is O(nÂ²) â‰ˆ 20Ã— the necessary volume. The cache key includes `page` (line 45), so each deep page also becomes its own ~2 MB Redis entry.
- **Fix:** `search_all` already accepts `p_cursor` (passed as `null` at line 69) â€” use it for keyset pagination like every other list route, instead of re-fetching the prefix.

### [PERF-007] Upload gate reads `UsageCounter` it discards and re-reads the plan row
- **Severity:** medium
- **Status:** fixed - remediated on branch remediation/audit-2026-10-11; full gate green (typecheck, lint, verify:css, verify:illustrations, verify:tokens, verify:lib-fork, test:visual 12/12 with zero baseline updates, root + admin production builds).
- **Location:** `src/lib/entitlements.ts:100-109`, `src/lib/entitlements.ts:194-249`
- **What:** `reserveVideoUpload` calls the full quota chain but only destructures `limit`:
  ```ts
  export async function reserveVideoUpload(userId: string): Promise<boolean> {
    const { limit } = await getRemainingVideoQuota(userId);   // :101  â€” only `limit` is used
    const admin = createAdminClient();
    const { data } = await admin.rpc("reserve_video_upload", { p_user_id: userId, p_limit: limit });
  ```
  and `getRemainingVideoQuota` (`:74-84`) issues both a `User` select and a `UsageCounter` select. Then `gateVideoUpload` calls `getRemainingVideoQuota(user.id)` a **second** time at `:248`, re-running the same `User` plan select.
- **Why it matters:** `POST /api/videos/create-upload` (`src/app/api/videos/create-upload/route.ts:169`) spends 6 sequential DB round-trips on the gate (AppSetting, UserÃ—2, UsageCounterÃ—2, `reserve_video_upload`) where 4 would do â€” 2 of them are provably redundant reads. This is the creator's first-blocking-step path.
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
  fires â€” while `row!.role` from `get_my_flow_state` is already in scope 20 lines later (`:251`).
- **Why it matters:** one extra service-role query on every `(main)` request. (It runs in parallel with the other flow reads, so the TTFB cost is ~0 â€” the cost is one wasted query per page load.)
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
- **Fix:** one SQL statement â€” `SELECT video_id, event_type, count(*) ... GROUP BY 1,2` â€” plus a `GROUP BY video_id, avg(pct)` for watch time. 5,000 rows â†’ ~200 aggregate rows; same numbers, ~50Ã— less wire.

### [PERF-010] Admin `/api/analytics` downloads 50,000 event rows + every published video row
- **Severity:** medium
- **Status:** fixed - remediated on branch remediation/audit-2026-10-11; full gate green (typecheck, lint, verify:css, verify:illustrations, verify:tokens, verify:lib-fork, test:visual 12/12 with zero baseline updates, root + admin production builds).
- **Location:** `apps/admin/src/app/api/analytics/route.ts:19-30`, `:50-54`, `:60-67`
- **What:**
  ```ts
  admin.from("interaction_events").select("viewer_id, created_at").gte("created_at", startIso).limit(50_000),  // :27
  admin.from("Video").select("title, description, viewCount, likeCount, createdAt, category:Category(name)").eq("status","PUBLISHED").order("likeCount",â€¦).limit(5),  // :28  OK
  admin.from("Video").select("categoryId, category:Category(name)").eq("status", "PUBLISHED"),  // :29  NO LIMIT
  ```
  Line 50 then builds 14 `Set<string>` of distinct viewers in JS; line 60 counts categories in JS from the unbounded row set.
- **Why it matters:** 50,000 rows (~2 MB JSON) pulled into a serverless function to compute `COUNT(DISTINCT viewer_id) per day` â€” a single SQL `GROUP BY`. Separately, **every** published Video row (unbounded) is downloaded to compute a category histogram that is 6 buckets wide.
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
- **Why it matters:** three integer counters per product, computed by streaming up to 20,000 event rows through the function. The result set could never exceed 200 rows Ã— 3 types = 600. ~800 KB of wire for 600 numbers.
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
- **Why it matters:** the dashboard's single headline number costs one full table scan's worth of rows over HTTP on every load. At 10k published videos â‰ˆ 300 KB per dashboard view, growing linearly.
- **Fix:** a `SELECT SUM(viewCount) FROM "Video" WHERE status='PUBLISHED'` RPC (the ledger's own PERF-011 fix design called for "SQL aggregates" â€” this one was missed).

### [PERF-013] Admin `/api/legal/pending` pulls 500 rows then filters/sorts/pages them in JS
- **Severity:** low
- **Status:** fixed - remediated on branch remediation/audit-2026-10-11; full gate green (typecheck, lint, verify:css, verify:illustrations, verify:tokens, verify:lib-fork, test:visual 12/12 with zero baseline updates, root + admin production builds).
- **Location:** `apps/admin/src/app/api/legal/pending/route.ts:18-23`, `:138-164`
- **What:** `.select(..., { count: "exact" }).eq("status","PENDING").order(...).limit(500)` then 3 hydration queries (`:56-63`, `:74-77`) and behaviour/search filters applied to the 500-row array in JS (`:138-159`) before `.slice(offset, offset+limit)` (`:164`).
- **Why it matters:** 500 rows Ã— ~6 fields + up to 200 `User` rows (`:61` `userIds.slice(0,200)` â€” silently truncates) are shipped per page view to display 50. Filters and pagination belong in the `where`/`range`.
- **Fix:** push `behavior`/search into PostgREST `.or()`/`.ilike()` and use `.range(offset, offset+limit-1)`; keep the 500-row cap only for the stats block, behind a separate aggregate query.

### [PERF-014] Admin audit-log routes `select("*")` including both JSONB snapshots, 500 rows at a time
- **Severity:** low
- **Status:** fixed - remediated on branch remediation/audit-2026-10-11; full gate green (typecheck, lint, verify:css, verify:illustrations, verify:tokens, verify:lib-fork, test:visual 12/12 with zero baseline updates, root + admin production builds).
- **Location:** `apps/admin/src/app/api/audit-logs/route.ts:13-17` + `:42`, `apps/admin/src/app/api/reports/[id]/audit/route.ts:17-23` + `:43-44`
- **What:** `.from("admin_audit_log").select("*").limit(500)`. `before` and `after` are full JSONB snapshots of the mutated resource. The mapper at audit-logs `:42` uses `e.after ?? e.before ?? null` â€” so `before` is transferred for every row even when `after` is present (the common case).
- **Why it matters:** 500 audit rows Ã— 2 JSONB blobs per page load. Audit snapshots on this app include whole user/video objects (`after: { title, body, sent, attempted, audience, batchId }`, `before: { status }` etc.), so payloads are not trivially small.
- **Fix:** explicit column list without `before`, plus a second targeted fetch for the â‰¤50 rows where `after IS NULL`. Apply the same to the report-audit variant.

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
      .from("User").select("totpEnabled, totpSecret").eq("id", authUser.id).maybeSingle();   // :90 â€” SECOND read of the same row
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
- **Why it matters:** `?limit=100000` makes the RPC materialise 100k deal rows and JSON-serialise them into a response whose `Cache-Control` is `public, s-maxage=60` â€” one anonymous request can force a large DB read and then be cached at the edge for a minute.
- **Fix:** `const limit = clampLimit(searchParams.get("limit"), 48, 24); const offset = clampOffset(searchParams.get("offset"));` â€” both helpers already exist.

### [PERF-018] Admin edge proxy runs 2 serial DB round-trips on static asset requests
- **Severity:** low
- **Status:** fixed - remediated on branch remediation/audit-2026-10-11; full gate green (typecheck, lint, verify:css, verify:illustrations, verify:tokens, verify:lib-fork, test:visual 12/12 with zero baseline updates, root + admin production builds).
- **Location:** `apps/admin/src/proxy.ts:242-244` (matcher), `:190`, `:196-200`
- **What:** the matcher is `"/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)"` â€” it excludes only images and `_next/static`. So `/sw.js`, `/manifest.json`, `/robots.txt`, `/_next/static/chunks/app/*.woff2` etc. all reach `:190 supabase.auth.getUser()` then `:196 supabase.from("User").select("role, isAdmin, totpEnabled")` â€” two sequential network calls.
- **Why it matters:** the service worker is re-fetched by the browser on every SW update check and on every PWA activation; each fetch pays two serial Supabase RTTs before returning bytes it already has cached.
- **Fix:** extend the matcher to exclude `sw\\.js|manifest\\.json|robots\\.txt|\\.(?:css|js|woff2?|json|txt|ico)$` â€” none of those need an admin session.

### [PERF-019] CSP report-uri HMAC re-imports the key on every request
- **Severity:** low
- **Status:** fixed - remediated on branch remediation/audit-2026-10-11; full gate green (typecheck, lint, verify:css, verify:illustrations, verify:tokens, verify:lib-fork, test:visual 12/12 with zero baseline updates, root + admin production builds).
- **Location:** `src/middleware.ts:217-221`, called from `:230` via `:356`
- **What:** `cspTokenHmac` does `await crypto.subtle.importKey("raw", â€¦)` then `sign`, on every single middleware invocation, including every `/api/*` fetch. The key material is a constant env var (`cspTokenKey()`, `:207-214`).
- **Why it matters:** `importKey` is a non-trivial WebCrypto operation repeated N times per page load (1 document + every client API call). Magnitude is unmeasured.
- **Fix:** memoize the imported `CryptoKey` in a module-level `let` keyed on the key string. **Measure first:** `console.time` around `cspTokenHmac` in a prod-like Edge run, or count how many times the middleware runs per navigation (it runs for every RSC navigation too, not just documents).

### [PERF-020] Creator analytics routes serialise 3 independent auth/entitlement reads
- **Severity:** low
- **Status:** fixed - remediated on branch remediation/audit-2026-10-11; full gate green (typecheck, lint, verify:css, verify:illustrations, verify:tokens, verify:lib-fork, test:visual 12/12 with zero baseline updates, root + admin production builds).
- **Location:** `src/app/api/creator/analytics/route.ts:10-23`, `src/app/api/creator/analytics/export/route.ts:11-24`, `src/app/api/creator/videos/[id]/analytics/route.ts:33-45`
- **What:** each route is `await rateLimit(...)` â†’ `await supabase.auth.getUser()` â†’ `await canViewAnalytics(user.id)` (which internally does a service-role `User` select via `getSubscription`). Three sequential network phases before any analytics work starts.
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
  import "@/features/feednext/feednext.css";     // :9  â€” 38.3 KB
  import "@/features/native/native.css";
  ```
  `src/app/(main)/layout.tsx:26` renders `<SideNav />` on **every** authenticated page (`/settings`, `/activity`, `/profile`, `/saved`, `/upload`, `/brand/*`, `/creator/*`, `/deals`, â€¦). `SideNav` (`:48-93`) only uses `sh-sidenav*` classes from `shell.css` â€” zero `fn-*` classes.
- **Why it matters:** a 38.3 KB feature stylesheet is in the render-blocking CSS of ~20 routes that never render a feed. It is 46% of the 83 KB of always-loaded CSS (globals 3.2 + tokens 2.1 + shell 9.2 + native 4.9 + legal 11.3 + ui 13.6 + pwa 1.1 + **feednext 38.3**). SP2's prod probe logged CSS at "15 KB" as a whole-chunk class and never attributed it.
- **Fix:** delete line 9. `src/app/feed/page.tsx:9` already imports the same file, and `src/app/page.tsx:3` renders `FeedPage`, so `/` and `/feed` are already covered. Move the import to `src/features/feednext/FeedNextClient/index.tsx` if any other entry point needs it.

### [PERF-022] `tldts` (123.5 KB minified) is statically imported into the client bundle of /feed, /saved, /u/[username]
- **Severity:** high
- **Status:** fixed - remediated on branch remediation/audit-2026-10-11; full gate green (typecheck, lint, verify:css, verify:illustrations, verify:tokens, verify:lib-fork, test:visual 12/12 with zero baseline updates, root + admin production builds).
- **Location:** `src/lib/product-url.ts:1`, reached via `src/features/feed/mappers.ts:3`, `src/features/feednext/components/ProductDock.tsx:6`, `src/features/feednext/FeedNextClient/index.tsx:21`, `src/app/(main)/saved/page.tsx:9`
- **What:** `import { parse } from "tldts";`. Measured on disk: `node_modules/tldts/dist/index.esm.min.js` = **123.5 KB** minified (plus `dist/data/trie.js` 135 KB raw source for the public-suffix list). `mappers.ts` is imported by `"use client"` files â€” `saved/page.tsx` is literally `"use client"` (`:1`) and imports `apiVideo` from `mappers.ts`, which imports `detectAffiliate` from `product-url.ts`.
- **Why it matters:** 123.5 KB of a public-suffix-list trie shipped to every feed/saved/profile client, to answer "is this one of 54 hard-coded marketplace domains" (`MARKETPLACE_DOMAINS`, `product-url.ts:72-125`) and "what is the registrable domain of this store link". The parsing work itself is trivially replaceable.
- **Fix:** `isKnownMarketplace` only needs an exact match against a 54-entry `Set` plus a `.myshopify.com` suffix test â€” both doable on `new URL().hostname` with zero dependency. `destinationDomain`/`parseStore` only need the registrable domain, which for the 54 known hosts (plus `*.myshopify.com`) is a two-label split. Keep `tldts` on the server path (upload validation) or drop it entirely behind a unit test that asserts identical verdicts on the existing corpus.

### [PERF-023] Feed downloads full-resolution posters for every video in an unbounded array
- **Severity:** high
- **Status:** fixed - remediated on branch remediation/audit-2026-10-11; full gate green (typecheck, lint, verify:css, verify:illustrations, verify:tokens, verify:lib-fork, test:visual 12/12 with zero baseline updates, root + admin production builds).
- **Location:** `src/features/feednext/FeedNextClient/parts/FeedSnap.tsx:92-104`, `src/features/feednext/components/VideoSlide.tsx:61-67`, `src/features/feed/FeedController.tsx:98-107`
- **What:** every slide in the `videos` array renders BOTH a CSS background and an `<img>` with no lazy loading:
  ```tsx
  <div className="fn-video-backdrop" style={{ backgroundImage: `url("${video.thumbnailUrl}")` }} aria-hidden />
  <img src={video.thumbnailUrl} alt="" className="fn-video" aria-hidden />   // :101 â€” no loading="lazy"
  ```
  The array is never trimmed: `loadMore` does `videos: [...prev.videos, ...fresh]` (FeedController `:103`) with no cap (SP2's F-PERF-003 ledgered "array NOT trimmed â€” windowing-only variant"). `thumbnailUrl` is the raw signed Bunny Stream thumbnail (`loadFeed.ts:35`, `signedStreamUrl(v.thumbnailUrl, 24*60*60)`) â€” never passed through `optimizedImageUrl`, and `NEXT_PUBLIC_BUNNY_STREAM_IMAGE_CDN` is empty per `AGENTS.md`, so no width/format transform is applied.
- **Why it matters:** a CSS `background-image` on a rendered element and an `<img>` without `loading="lazy"` are both eagerly fetched by the browser, for every element in the DOM, whether scrolled into view or not. At the documented 85 KB per Bunny thumbnail (`AGENTS.md` Bunny section), a 10-video first paint pulls **~850 KB of images** to show 1; a 30-video feed pulls ~2.5 MB. SP2 windowed the `VideoSlide` *composition* (k=2) but the outer shell + poster for all N slides remains eager.
- **Fix:** add `loading="lazy"` + `decoding="async"` to line 101 and drop the duplicate `fn-video-backdrop` background for the same URL (one fetch is deduplicated, but the second element is still a layout/paint cost), or â€” better â€” replace the per-slide poster with a single windowed poster for `liveIndex Â± 1` and a flat `--fn-surface-2` fill beyond that. Also push the thumbnails through the Bunny pull zone with `width=480&format=webp`.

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
  `DiscoverNext` â€” the sibling page built from the same `loadTrending` payload â€” wraps every one of the same asset classes in `<OptimizedImage src={optimizedImageUrl(..., { width: N })} />`, which defaults to `loading="lazy"` (`src/components/ui/OptimizedImage.tsx:46`).
- **Why it matters:** up to 26 images at native resolution, all fetched during first paint, where `/discover` fetches downscaled WebP lazily. `product.imageUrl` is a creator-supplied marketplace image which can be 1000Ã—1000+; rendering it into a ~120 px card is a pure waste. SP2 never opened either file.
- **Fix:** port the `DiscoverNext` pattern â€” swap all four `<img>` for `<OptimizedImage src={optimizedImageUrl(x, { width, height, fit: "cover" })} width={â€¦} height={â€¦} />`. ~5 lines, byte-identical visual result.

### [PERF-025] `next/image` is not used anywhere; `images.remotePatterns` is dead config and there is no image optimisation at all
- **Severity:** medium
- **Status:** fixed - remediated on branch remediation/audit-2026-10-11; full gate green (typecheck, lint, verify:css, verify:illustrations, verify:tokens, verify:lib-fork, test:visual 12/12 with zero baseline updates, root + admin production builds).
- **Location:** `next.config.js:22-27`, `src/components/ui/OptimizedImage.tsx:37-38` (with `eslint-disable @next/next/no-img-element`), `src/app/layout.tsx:29`
- **What:** `grep -n "next/image" src/**/*.tsx` returns **zero** matches. Every image in the app is a raw `<img>`. `next.config.js` still declares:
  ```js
  images: { remotePatterns: [ { hostname: "*.b-cdn.net" }, { hostname: "*.supabase.co" } ] },
  ```
- **Why it matters:** (a) the `images` block configures an optimizer that is never invoked â€” misleading dead config; (b) no responsive `srcset`, no automatic `format: avif/webp`, no `Cache-Control` on `/_next/image` â€” all image weight is whatever the origin serves, at whatever resolution the URL implies; (c) `layout.tsx:29` `export const dynamic = "force-dynamic"` means Next's automatic image optimization is moot anyway, but the config implies otherwise.
- **Fix:** either delete the `images` block (honest) or, better, adopt `next/image` where signed-URL constraints allow. Independently: `next.config.js` has **no `poweredByHeader: false`**, so every response carries `X-Powered-By: Next.js` (byte overhead + version disclosure on ~40 resource types per page).

### [PERF-026] `motion/react` is statically imported by two components mounted in the root layout
- **Severity:** medium
- **Status:** fixed - remediated on branch remediation/audit-2026-10-11; full gate green (typecheck, lint, verify:css, verify:illustrations, verify:tokens, verify:lib-fork, test:visual 12/12 with zero baseline updates, root + admin production builds).
- **Location:** `src/components/pwa/PushPrompt.tsx:4`, `src/components/pwa/InstallPrompt.tsx:4`, mounted at `src/app/layout.tsx:198-199`
- **What:** both import `import { motion, AnimatePresence, useReducedMotion } from "motion/react"`, and `motion/dist/es/react.mjs` resolves to `import * as fm from 'framer-motion'; export * from 'framer-motion';` â€” a **namespace import of the whole barrel**. Both components render unconditionally in `<body>` on every route.
- **Why it matters:** the animation runtime is in the shared client chunk graph of every page, including `/login`, `/settings`, `/offline`. Note: SP2 explicitly logged this as **deferred, not fixed** â€” progress.md Task 20 log: *"motion-library cut DEFERRED with reasoning in Task 20 log"*. So it is an open item, not a closed one.
- **Fix:** `next/dynamic(() => import('./PushPrompt'), { ssr: false })` in the layout (same pattern SP2 used for hls.js), or drop to CSS transitions â€” `AnimatePresence` is only used for enter/exit fades.
- **Measure:** run `next build` and grep `.next/static/chunks` for the framer-motion feature bundle (`dist/cjs/feature-bundle-riC1cckV.js` is 62.4 KB minified on disk); report the emitted chunk size before/after the dynamic import.

### [PERF-027] Unread-count poll keeps firing in hidden tabs (the class SP2 fixed for deals but not here)
- **Severity:** medium
- **Status:** fixed - remediated on branch remediation/audit-2026-10-11; full gate green (typecheck, lint, verify:css, verify:illustrations, verify:tokens, verify:lib-fork, test:visual 12/12 with zero baseline updates, root + admin production builds).
- **Location:** `src/providers/unread-count-provider.tsx:57-59`
- **What:**
  ```ts
  const interval = setInterval(() => { if (!cancelled) void fetchCount(); }, 60_000);
  ```
  No `document.visibilityState` gate and no `visibilitychange` listener. `fetchCount` (`:25`) hits `/api/notifications/unread` with `cache: "no-store"` â€” a forced-uncached, rate-limited, `force-dynamic` request.
- **Why it matters:** 1 uncached API request per minute per open tab, forever, including tabs the user has backgrounded. A user with the PWA open overnight accrues ~480 requests; a rate-limited endpoint (30/min per IP is not the binding limit, but the Upstash consume is) burns request budget and adds server load for zero user-visible value. This is precisely the fix SP2 shipped for `DealsClient` (PERF-UI-010, "polling signature-gated + paused when hidden") â€” the provider was not given the same treatment.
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
- **Why it matters:** the page's LCP element is a skeleton for the whole duration of (JS parse + hydration) + (1 full API RTT). The server already has the viewer (`src/app/(main)/saved/layout.tsx:6` calls `requireAuthOrRedirect()`), so the list could be rendered server-side exactly the way `/feed` does it (`src/app/feed/page.tsx:71` â†’ `initialVideos`). SP2's PERF-UI-008 fixed the *duplicate* profile fetch on `/u/[username]` but did not address the class: client-fetched list data behind a skeleton.
- **Fix:** convert `page.tsx` to a server component that reads `GET /api/saved`'s data source directly (or adds a `loadSaved()` server helper, mirroring `src/features/feed/loadFeed.ts`) and pass `initialVideos` + `initialNextCursor` to the existing client component, which keeps its cursor-based load-more.

### [PERF-029] `/u/[username]` video grid is client-fetched even though the server already resolved the profile
- **Severity:** medium
- **Status:** fixed - remediated on branch remediation/audit-2026-10-11; full gate green (typecheck, lint, verify:css, verify:illustrations, verify:tokens, verify:lib-fork, test:visual 12/12 with zero baseline updates, root + admin production builds).
- **Location:** `src/app/(main)/u/[username]/page.tsx:7-14`, `:65`, `src/app/(main)/u/[username]/ProfileClient.tsx:50-93`
- **What:** the page resolves the profile via `fetchProfileByUsername` (React-`cache`d) and passes it as `initialUser` (`:65`), but the video grid is fetched in a mount effect:
  ```ts
  if (initialId) { loadVideos(initialId); }   // ProfileClient:68-69 â†’ GET /api/feed?creatorId=â€¦
  ```
  The server render emits the 6-tile skeleton (`:107-113`).
- **Why it matters:** 1 uncached `/api/feed` round-trip after hydration for content the server could have fetched in parallel with `fetchProfileByUsername`. The page's grid â€” its only real content â€” cannot paint until then. (Tradeoff to weigh: SSR-ing it moves the cost to TTFB; the honest version is to fetch it server-side and stream, not to leave it client-only.)
- **Fix:** fetch the creator's videos in `page.tsx` with the same `loadFeed(params, â€¦)` helper `/feed` uses and pass `initialVideos`, keeping the effect only for the no-`initialUser` fallback branch.

### [PERF-030] Feed subscribes to an unfiltered, platform-wide `Video` realtime channel
- **Severity:** medium
- **Status:** fixed - remediated on branch remediation/audit-2026-10-11; full gate green (typecheck, lint, verify:css, verify:illustrations, verify:tokens, verify:lib-fork, test:visual 12/12 with zero baseline updates, root + admin production builds).
- **Location:** `src/features/feednext/FeedNextClient/hooks/useFeedRuntime.ts:322-350`, `src/lib/realtime.ts:30-67`
- **What:**
  ```ts
  useLiveTable({ table: "Video", event: "*", onEvent: ({ eventType, new: row, old: oldRow }) => { ... } });
  ```
  No `filter`, so Postgres changes for **every** Video row in the database are pushed to every open feed tab: every INSERT, every UPDATE (including counter bumps), every DELETE. SP2 F-PERF-009 deleted the *duplicate* INSERT channel (2â†’1) but kept this unfiltered one; the ledger still describes the residual as "any publish anywhere â†’ `checkFresh` â†’ throttled-20s full refetch per open feed tab".
- **Why it matters:** `checkFresh` (`:276-290`) issues a **full `GET /api/feed`** (a `get_feed_videos` RPC returning up to 50 fully-formatted videos, including signed stream URLs for each) for a PUBLISHED INSERT â€” throttled to once per 20 s, but unbounded across tabs and across the platform's publish rate. On a platform with many creators publishing, every feed tab pulls a full feed payload at up to 3Ã—/min per new publish.
- **Fix:** if the only signal needed is "a new PUBLISHED video exists", have the webhook/publish path set a cheap `realtime.broadcast` channel event (a single integer) instead of subscribing to `postgres_changes` on `Video`. Then `checkFresh` can compare a version integer before deciding to refetch.
- **Measure:** confirm `Video` is in the `supabase_realtime` publication and count `wss` frames per minute on `/feed` during a publish burst (Chrome DevTools Network â†’ WS).

---

## CSS / assets

### [PERF-031] `legal.css` (11.3 KB) and `ui.css` (13.6 KB) reach every page through root-mounted components
- **Severity:** low
- **Status:** fixed - remediated on branch remediation/audit-2026-10-11; full gate green (typecheck, lint, verify:css, verify:illustrations, verify:tokens, verify:lib-fork, test:visual 12/12 with zero baseline updates, root + admin production builds).
- **Location:** `src/features/legal/PreferencesDialog.tsx:16`, `src/components/ui/Toast.tsx:6-7`, `src/components/pwa/InstallPrompt.tsx:8`, `src/components/pwa/PushPrompt.tsx:24`, `src/components/pwa/StuckUserDetector.tsx:7`
- **What:** `PreferencesDialog` is rendered by `ConsentProvider` (`src/providers/consent-provider.tsx:174`) which lives in the root `Providers` (`src/providers/index.tsx:16`), and `ToastProvider` is at `src/providers/index.tsx:13`. Both pull feature stylesheets into the shared chunk graph of every route.
- **Why it matters:** 24.9 KB of source CSS (â‰ˆ30% of the always-loaded total after PERF-021 is fixed) for components that are hidden on almost every page â€” `ToastProvider` renders nothing until a toast fires; `PreferencesDialog` returns null unless consent is undecided.
- **Fix:** lower priority than PERF-021; the practical version is to fold the handful of rules those dialogs need (`lg-*`, toast) into a shared `ui.css` that already loads, and delete the feature-scoped imports.

### [PERF-032] Product/store images are rendered at 48â€“104 px from unoptimised source URLs
- **Severity:** low
- **Status:** fixed - remediated on branch remediation/audit-2026-10-11; full gate green (typecheck, lint, verify:css, verify:illustrations, verify:tokens, verify:lib-fork, test:visual 12/12 with zero baseline updates, root + admin production builds).
- **Location:** `src/features/feednext/components/ProductDock.tsx:95-100`, `src/features/feednext/components/FeedDesktopSide.tsx:100`, `src/features/feednext/components/ProductSheet.tsx:133`, `src/app/(main)/video/[id]/VideoPlayerClient/parts/PlayerContent.tsx:106`
- **What:**
  ```tsx
  const image = product.realImageUrl || product.imageUrl;          // ProductDock:95
  <img src={image} alt="" className="fn-product-img" width={48} height={48} loading="lazy" />
  ```
  No `optimizedImageUrl`. `realImageUrl` is a creator-supplied marketplace image (`isHttpsUrl`-validated only, `src/app/api/videos/route.ts:192-199`) that can be any size.
- **Why it matters:** a creator-supplied 1200Ã—1200 marketplace photo is downloaded to paint a 48Ã—48 dock chip. `loading="lazy"` is present here (good), but the bytes are still full-resolution. These are the images that DO get fetched on every feed slide.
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
- **Why it matters:** (a) No explicit `Cache-Control` for `/icons/*`, `/brand/*`, `/splash/*` or `manifest.json` â€” these fall back to Vercel defaults, which are usually fine for `public/` assets, so the ceiling is low; (b) no `regions` pin means functions run in the default region while Supabase (likely ap-south-1 for an India-targeted app per the Zoho `.in` datacenter notes in `AGENTS.md`) is elsewhere â€” every one of the ~13 sequential DB round-trips in PERF-004/PERF-005 pays cross-region RTT.
- **Fix:** add `{"source":"/manifest.webmanifest","headers":[{"key":"Cache-Control","value":"public, max-age=0, must-revalidate"}]}` and pin `regions: ["bom1"]` if Supabase is in Mumbai. **Validate first:** confirm the Supabase project region before pinning, or the change is a regression.

### [PERF-035] `middleware.ts` clones every request's headers and mints a per-request HMAC for static-ish navigations
- **Severity:** info
- **Status:** fixed - remediated on branch remediation/audit-2026-10-11; full gate green (typecheck, lint, verify:css, verify:illustrations, verify:tokens, verify:lib-fork, test:visual 12/12 with zero baseline updates, root + admin production builds).
- **Location:** `src/middleware.ts:335-358`
- **What:** every request pays `new Headers(request.headers)` (full copy) + `btoa(crypto.randomUUID())` nonce + `crypto.subtle.importKey` + `crypto.subtle.sign` before any routing decision, and the matcher (`:507-512`) excludes only `_next/static`, `_next/image`, `_next/data` and a handful of filenames â€” so RSC navigations, prefetches and every `/api/*` fetch all run it.
- **Why it matters:** small per invocation, but it multiplies by request count. SP2 PERF-UI-004 already hoisted the rate-limit/maintenance reads one tick earlier; the remaining crypto work is unmeasured.
- **Fix:** fold into PERF-019's memoisation (one `let importedKey`). Measure before touching anything else here â€” the middleware's ordering is load-bearing for the 429 gate (SP2 pinned "consume-before-passthrough intact").

---

## Round-trip depth of the authenticated `(main)` render (2026-10-19)

Target route: **`/settings`** — the route whose warm response `next.config.js:27`
records as "400ms warm / 2.45s cold on Settings". `force-dynamic` at
`(main)/layout.tsx`, `settings/layout.tsx` and `settings/page.tsx`; GoTrue
verification in `getFlowState`; `get_my_flow_state` in the same function;
`get_my_auth_profile` in `getCurrentUser`; page-specific RPCs
(`get_my_blocked_users`, `get_my_account_paths`, `brand_profile_complete`).

### Method

- **Timing** — `next build` + `next start` (production, not dev). BEFORE and
  AFTER are two separate production servers on two ports, probed
  **alternately** (A,B,A,B,…) so drift in network conditions, Supabase load or
  machine load lands on both conditions equally. 60 iterations per condition
  after 5 warm-ups each. `TTFB = responseStart − requestStart`, i.e. server
  processing only.
- **Call counts** — both trees were also rebuilt against a local counting proxy
  in front of Supabase, so the number of Supabase calls each build makes for one
  page request is measured, not inferred.
- **SQL** — live `pg_get_functiondef` + `EXPLAIN ANALYZE` over `DATABASE_URL`.

### The cost is round-trips, not SQL

Every one of the Supabase calls this route makes costs ~100–125 ms p50 from this
machine, while the same statements execute in 0.3–5 ms of server time. The
database has 33 `User` rows; every lookup is a PK or an indexed `userId`. There
is no missing index and no scan to fix — the problem is how many HTTP hops sit
in series.

---

### [PERF-036] `getFlowState` serialises reads that need none of each other (severity: high) — FIXED
- **Location:** `src/lib/flow/server.ts`
- **What:** the gate awaited `auth.getUser()` before starting anything, then ran
  `get_my_flow_state` / `get_my_mfa_state` alongside a `getSubscription()` →
  `getRemainingVideoQuota()` chain that was itself two sequential reads.
- **Why it matters:** `get_my_flow_state` and `get_my_mfa_state` take no
  arguments — they self-scope with `auth.uid()` inside SQL and ride the access
  token `@supabase/ssr` already decoded from the cookie — so they cannot consume
  GoTrue's answer. And `get_my_flow_state` is `SECURITY DEFINER` and already
  returns the true `User.plan` / `User.planStatus`, so `getSubscription()` was
  re-reading a row the caller was holding, which serialised the counter behind it.
- **Fix:** start both RPCs in the same tick as the verification (gated on a
  session cookie so a guest still sends nothing; the starters stay callable so an
  authenticated-but-cookie-less request still gets its read), and derive the plan
  from the flow row via a new pure `subscriptionFromPlanRow()`.

### [PERF-037] GoTrue verification sharing — HARDENED, and the original premise was WRONG (severity: info)
- **Location:** `src/lib/supabase/auth-user-cache.ts`, `src/lib/session.ts`
- **Correction:** PERF-004 claimed every `(main)` request issued
  `supabase.auth.getUser()` twice. Measured against the counting proxy, `/settings`
  made **exactly one** `GET /auth/v1/user` before the change, so on this route the
  duplicate never existed and there was nothing to reclaim.
- **What did change:** the sharing was made order-independent. PERF-004 handed
  over only the *settled* answer; the App Router renders a route's layouts and its
  page concurrently, so whichever reached GoTrue first left the other to call it
  again. `verifyAuthUser()` now shares the in-flight promise, so one verification
  per request regardless of ordering, and failures — including the
  `{ data: { user: null }, error }` shape supabase-js actually returns, not just a
  rejected promise — are never retained.
- **Tests:** `src/lib/supabase/auth-user-cache.test.ts` pins concurrent sharing,
  per-request scoping, cross-user isolation, and both failure shapes. The
  non-throwing-failure case initially failed against the implementation and was a
  real bug in it.

### [PERF-038] `get_my_flow_state` and `get_my_auth_profile` read the same `User` row (severity: medium) — FIXED
- **Location:** `src/lib/flow/server.ts`, `src/lib/session.ts`, `src/lib/routes.ts`
- **What:** two PostgREST calls against the same row under the same `auth.uid()`
  scope; `get_my_flow_state` returns a strict superset of `get_my_auth_profile`.
- **First attempt failed, and the counting proxy said so.** Ordering
  `settings/page.tsx` to await `getFlowState()` first was not enough: the proxy
  still showed `get_my_auth_profile` on every request, because
  `settings/layout.tsx`'s `requireAuthOrRedirect()` renders concurrently with the
  `(main)` layout and reached `getCurrentUser()` first.
- **Fix:** `requireAuthOrRedirect()` now awaits `getFlowState()` before
  `getCurrentUser()`. The flow state is already resolved by the `(main)` layout
  (a cache hit, not a second computation) and with no session cookie it issues no
  queries at all, so a guest pays nothing. Verified: the RPC is gone.
- **Hand-over is guarded, never coerced** — if any NOT NULL column is unexpectedly
  null nothing is published and `getCurrentUser()` issues its own RPC as before.

### [PERF-039] `/settings` re-read the plan row and usage counter the flow gate had just read (severity: medium) — FIXED
- **Location:** `src/app/(main)/settings/page.tsx`
- **What:** the page called `getSubscription(user.id)` and then
  `getRemainingVideoQuota(user.id, subscription)` — rows `getFlowState` had
  already resolved in the same request, in the same render. It also gave them
  their own phase, so the page cost two phases instead of one.
- **Fix:** take `quota` from the resolved flow state. The read remains as a
  fallback for the degraded case where the flow gate's entitlement read failed, so
  no number is ever fabricated.

### [PERF-040] Cross-region latency — investigated; there is no region mismatch (severity: info)
- **Status:** investigated, **no change made**, because there is nothing to change.
- **Vercel function region: `bom1` (Mumbai).** Read from the live deployment's
  `x-vercel-id: bom1::bom1::…` header.
- **Supabase region: `ap-south-1` (Mumbai).** Determined by connecting to each
  per-region Supavisor host with the project's tenant identifier — only
  `aws-0-ap-south-1.pooler.supabase.com` accepts the credentials; every other
  region returns `tenant/user <ref> not found`.
- **Conclusion:** app and database are already co-located. Adding
  `regions: ["bom1"]` to `vercel.json` would be a **no-op**, and PERF-034's own
  instruction to confirm the region before pinning is satisfied — the answer is
  "already there".
- **Where the residual latency actually is.** A single request to the API host,
  broken into stages from this machine (Asia/Calcutta): DNS 1 ms, TCP ~43 ms, TLS
  ~35 ms, TTFB ~107 ms. The edge serving this client is Cloudflare **Hyderabad**
  (`cf-ray: …-HYD`), not Mumbai. So roughly 78 ms is connection setup and ~107 ms
  is edge+origin processing — neither of which is a region mismatch between
  Vercel and Supabase, and neither is addressable from application code. This is
  also NOT what Vercel experiences (it enters through a different Cloudflare PoP);
  measuring Vercel's own path would require instrumenting production.
- **The only remaining lever from the app side is fewer round-trips**, which is
  what PERF-036/038/039 do.

---

### Measured result

**Interleaved A/B, two independent runs of 60 iterations per condition, production
builds, same machine:**

| stat | BEFORE | AFTER (run 1) | change | BEFORE | AFTER (run 2) | change |
|---|---|---|---|---|---|---|
| min | 364.2 ms | 263.7 ms | −27.6% | 366.6 ms | 260.7 ms | −28.9% |
| p25 | 385.7 ms | 296.9 ms | −23.0% | 392.7 ms | 295.6 ms | −24.7% |
| **median** | **404.8 ms** | **308.7 ms** | **−23.8%** | **405.4 ms** | **302.6 ms** | **−25.4%** |
| p75 | 431.2 ms | 322.8 ms | −25.1% | 417.7 ms | 323.3 ms | −22.6% |
| **p95** | **545.5 ms** | **371.9 ms** | **−31.8%** | **455.6 ms** | **349.1 ms** | **−23.4%** |
| max | 655.8 ms | 408.6 ms | −37.7% | 507.3 ms | 476.8 ms | −6.0% |
| mean | 416.9 ms | 311.6 ms | −25.3% | 406.8 ms | 310.0 ms | −23.8% |
| stdev | 52.2 ms | 25.4 ms | −51.4% | 27.1 ms | 30.1 ms | +11.2% |

Welch t = 13.93 (run 1, df 85) and 18.38 (run 2, df 117), both **p < 0.0001**.

What replicates: the median (−23.8%, −25.4%), the mean (−25.3%, −23.8%), and a
consistent improvement at every percentile up to p95. What does **not** replicate
is the variance claim — run 1 showed the standard deviation halving, run 2 showed
it flat. That was noise, and no variance-reduction claim is made. The two runs
agree on the thing that matters: roughly a quarter of server processing time,
removed, with p95 improving by 23–32%.

**Supabase calls per authenticated `GET /settings`** (measured through the counting proxy):

| | before | after |
|---|---|---|
| calls | 9 | 7 |
| removed | — | `GET /rest/v1/User` (duplicate plan read), `POST rpc/get_my_auth_profile` (duplicate profile read) |
| GoTrue `GET /auth/v1/user` | 1 | 1 (unchanged — see PERF-037) |

**Guest request (no session cookie), both builds:** 1 Supabase call
(`get_my_auth_profile`), 307 → `/login?redirect=%2Fsettings`, and **zero**
speculative RPCs — confirming the speculation gate.

### Browser-side cost, reported separately (Chromium, desktop 1280×800, n=10)

| stage | what it is | p50 |
|---|---|---|
| `responseStart − requestStart` | **server processing** | 290 ms |
| `responseEnd − requestStart` | + body transfer | 384 ms |
| `domContentLoaded` | **browser navigation** | 519 ms |
| `loadEvent` | + all subresources | 532 ms |
| `first-contentful-paint` | **time to first visible content** | 476 ms |
| `largest-contentful-paint` | largest element painted | 664 ms |

Only ~290 ms of the ~476 ms to first paint is server work; the remainder is
browser parse and paint of a ~61 KB document and its subresources, which this
change does not touch. The server-side win is ~24% of server processing and
~20% of time-to-first-paint — not a 24% cut to the whole navigation.

### Cold starts — measured separately, and the production figure is NOT claimed

Warm-request numbers say nothing about cold starts, so these were measured on
their own: a freshly spawned `next start` process answering its **first** request
(n=6 per condition, alternating).

| | boot-to-serving | COLD first request | warm median |
|---|---|---|---|
| before | 7612 ms | 946 ms | 405 ms |
| after | 7927 ms | 816 ms | 317 ms |

The cold improvement (−14%) is smaller than the warm one (−22%), as expected:
the cold path is dominated by fixed costs this change does not touch (module
loading, first Supabase DNS + TLS).

**This is a LOCAL process cold start.** A Vercel Lambda cold start additionally
pays image pull and lambda init and can only be measured on a real deployment.
The 2.45 s cold figure in `next.config.js` is **not** established as improved by
this work, and no claim is made about it.

### Behaviour and security

- `SettingsClient` props (`me`, `role`, `blockedCount`, `quota`,
  `accountSection`, `canSeeBilling`) are identical between the before and after
  builds.
- 1026 unit tests pass (891 main incl. 21 new ones, 135 admin);
  `test:visual` 12/12 with zero baseline updates; typecheck, lint,
  verify:css / illustrations / tokens / crons / lib-fork all clean.
- Nothing is cached across requests or across users: every hand-over lives in a
  React-`cache()`-scoped store keyed on the request's own Supabase client, and
  every read that can carry personal data is still an `auth.uid()`-scoped RLS
  query. No RLS policy, grant or function was altered and no authentication or
  authorization check was removed.
- **Speculative RPC safety** is pinned by `src/lib/flow/server.test.ts`: a guest
  (no session cookie) sends zero RPCs; a request with a cookie but an invalid
  token that returns a fully-populated ADMIN row still returns `UNAUTHENTICATED`
  with no field of that row reachable; a throwing `getUser` degrades to
  `UNAUTHENTICATED` rather than crashing; an unreadable profile row is
  `ONBOARDING_REQUIRED`, never an admin session; an MFA-enabled account without
  the verified cookie routes to `MFA_REQUIRED`.

### Not addressed

- **Client-side transitions were not timed.** The blocking `PreferencesDialog`
  intercepts pointer events for a session that has not accepted its policies
  (AGENTS.md CTRL-BUG-008 / CTRL-FLOW-001), so a click-driven router transition
  cannot be timed with a fresh account. Repeat navigation is additionally
  governed by `staleTimes: { dynamic: 15 }`.
- **The Vercel→Cloudflare→Supabase path itself is unmeasured.** PERF-040 locates
  the latency from this machine; reproducing Vercel's own path needs production
  instrumentation.

---

## Round 2: the timing instrumentation was itself leaking data

Added while trying to decompose the 2.45 s cold start. Nothing here changes
product behaviour; it is a correction to a diagnostic built in round 1.

### [PERF-041] Timing state was global, not per-request (severity: high, in the instrument) - FIXED

Round 1 kept phase lists and a start timestamp in module-level singletons and
cleared them on request entry. That is correct for **sequential** requests only.
With two requests in flight in the same instance, request A suspending on an
`await` while request B ran to completion produced this:

```
A header: B_only;dur=0;desc="request B phase", A_last;dur=0.1;desc="request A phase 2"
B header: B_only;dur=0;desc="request B phase"
```

**Request A's response carried request B's phase name and duration verbatim** -
a cross-request leak in our own diagnostic, of exactly the kind the instrumentation
existed to rule out. Any consumer reading the header would have measured the
wrong request.

Fixed by keying every store on the per-request id middleware already mints
(`x-gn-rid`), rather than on arrival order:

- Concurrent requests hold different ids, therefore different stores.
- `report()` removes the scope from the registry **and** clears the captured
  store, so a reported scope cannot be replayed. The registry half alone was not
  enough - the closure kept the phases alive, which the test caught.
- Edge and render can never collide: they are separate processes with separate
  module instances.

19 tests in `src/lib/server-timing.test.ts` pin this: interleaved scopes, 20
concurrent scopes marked round-robin, sequential reuse, bounded registry,
re-entrant marks, and per-user data separation.

### Timestamp semantics were ambiguous, and one was wrong

`Server-Timing`'s `dur` is an **elapsed duration**, but round 1 emitted the
**absolute offset since request start** into that field. Any consumer summing
`dur` to rebuild a timeline would have been wrong. Now:

| field | meaning |
|---|---|
| `at`  | absolute offset from this request's start (ms) |
| `dur` | elapsed time since the previous phase (ms) - the spec grammar |

`desc` carries the offset in plain text (`... (at +123.4ms)`) so a header read
in isolation is still unambiguous. Offsets are monotonic (clamped defensively),
phase names are unique per request, and deltas telescope to the total so offsets
remain recoverable.

### A note on what "cold" can and cannot mean

The round-1 `processFirstRequest` flag counted **timed** requests, so a warm
instance that had been serving ordinary traffic for hours reported `true` the
moment its first timed request arrived. It was renamed
`firstTimedRequestInProcess` and its doc comment now states the limitation
explicitly, with a test that pins it.

**It is not a cold-start signal and must never be used as one.** So is "it was
the first request the harness sent", which measures the harness.

### Observable vs unobservable on Vercel

The response headers are finalised **before** the render runs, so a
header-borne timeline can never be complete - this is a structural constraint,
not a bug to fix. The render timeline therefore goes to the platform log
(`GN_TIMING ...`, written when the render ends) and is joined to the client
sample on `rid`. `vercel logs --json --request-id` makes that correlation
available.

Measurable:

- TCP connect, TLS handshake, time to headers, time to first body byte, time to
  last byte (client side, per request)
- edge phase timings (`Server-Timing` response header)
- render phase timings and render total (log line, joined on `x-gn-rid`)
- the **unexplained residual** = total - (edge + render)

Not measurable from inside the function:

- **platform initialisation** - image pull and lambda boot complete before any
  application code runs. It appears only as residual, mixed with queueing and
  network time, so the residual *bounds* the cold portion rather than
  identifying it.
- whether a warm instance was idle or actively serving
- edge PoP to region network path beyond the TCP/TLS handshake

The 2.45 s figure therefore remains **undecomposed**. No decomposition is
inferred, and no cold-start improvement is claimed for the round-1 work.

### Measured against a real deployment (preview only, never production)

Deployment `shristadz-nwna83t4t-…`, region `bom1` (Mumbai), plan Hobby,
`SERVER_TIMING_ALLOWED=1` set on the **preview** environment only.

Client side via curl `-w %{json}` (so TCP/TLS are separable), server side via the
`Server-Timing` header plus the `GN_TIMING` log line joined on `rid`.

**Warm series — 30 requests, 5 s apart, all HTTP 200.**

| stage | median | p95 |
|---|---|---|
| TCP connect | 98.4 ms | 131.5 ms |
| TLS handshake | 85.6 ms | 100.9 ms |
| edge total (middleware) | 14.2 ms | 184.3 ms |
| render total (server work) | 185.3 ms | 876.9 ms |
| **complete (end to end)** | **670 ms** | **1695 ms** |
| unexplained residual | 440.9 ms | — |

So of a 670 ms warm request, the application itself accounts for ~200 ms
(edge 14 + render 185). The other ~440 ms is connection setup (184 ms) plus the
origin round-trip and body transfer. **The server is not the dominant term on
this path.**

**Instance continuity.** `processAgeMs` rises monotonically 11 076 ms → 221 659 ms
across the matched samples. That is direct evidence a single process served that
entire span — much stronger than the freshness flag, and it rules out cold
starts for those requests.

**The warm series contains zero genuine cold starts.** The residual distribution
over matched samples (258.9 … 627.3 ms) is continuous, with no bimodal cluster;
nothing resembles an initialisation spike.

**A measurement artefact, caught and corrected.** Six early requests (indices 0–6)
looked like cold starts (first byte 771–2035 ms) but had no render log yet. With
`explained = edge_total` alone their residual absorbs the entire render duration,
producing exactly the signature of a cold start. The classifier now reports those
as `unclassified-no-render-log` and never as cold — otherwise it would have been
measuring Vercel's log-ingestion lag and calling it platform initialisation.

### Why a residual cannot identify a cold start

The residual is real but it is not a clean signal: it absorbs connection setup,
the edge→origin leg, queueing and body streaming. From this workstation the
warm floor is ~288 ms (p10 of observed residuals), which is larger than a modest
cold start would add. The classifier therefore derives its threshold from the
run's own floor rather than hard-coding one, and labels the result
`cold-suspect`, never `cold`.

A late request in the idle series already showed `firstTimedRequestInProcess:
false` on a freshly-scaled deployment, which is the field misbehaving exactly as
its documentation warns.

**Status of the 2.45 s figure:** still **not decomposed**. The warm path is now
fully accounted for. The cold path requires the idle series, and even there the
initialisation window remains invisible from inside the function by construction.

### The round-1 optimisations, verified on production render traces

The `GN_TIMING` payloads make the round-1 work directly observable. Three warm
samples, phases as recorded (offset in ms from render entry):

```
render_enter            +0.0     flow_gate_done          +85.3
flow_cookie_checked     +0.4     session_reads_resolved  +85.4
flow_rpcs_issued        +0.5     page_reads_done         +146.5
flow_auth_verified      +45.9    page_reads_all_done     +146.8
flow_flowrpc_resolved   +57.3
flow_quota_resolved     +85.0
flow_mfarpc_resolved    +85.0
```

- **PERF-036 (parallel flow reads) — confirmed.** The RPCs are issued at +0.5 ms
  and GoTrue verification resolves at +45.9 ms *while `get_my_flow_state` is
  still outstanding* (resolves +57.3 ms). They genuinely overlap in production;
  they are not merely arranged to.
- **PERF-038 (flow row handed to `getCurrentUser`) — confirmed, and this is the
  sharpest number in the investigation.** `session_reads_resolved` lands **0.1 ms**
  after `flow_gate_done`. That is only possible if the profile came from the flow
  row; the standalone `get_my_auth_profile` RPC it replaced costs 60–100 ms on
  this path.
- **PERF-039 (no duplicate plan/usage reads) — confirmed.** `page_reads_all_done`
  is **0.3 ms** after `page_reads_done`. Resolving quota and creator capability
  there costs no round-trip at all now.

`flow_quota_resolved` and `flow_mfarpc_resolved` share an identical offset in
every sample, so those two speculative calls also run concurrently.

### Two corrections the production data forced

**1. A large residual does not mean a cold start.** One captured sample ran on
an instance **364 904 ms old** and took 1467 ms, of which `get_my_flow_state`
alone went 378 ms → 1098 ms. That is a slow database round-trip on a warm
instance, and its residual is large for exactly the same reason a cold start's
would be. A residual-only rule labels it "cold".

Classification is therefore anchored on **`processAgeMs`** — milliseconds since
the serving process evaluated its modules:

| processAgeMs | verdict |
|---|---|
| ≤ 5 000 ms | `cold-consistent` (the process was freshly booted) |
| > 5 000 ms, residual near floor | `warm-consistent` |
| > 5 000 ms, residual high | `warm-instance-slow` (slow I/O, not initialisation) |
| no render log | `unclassified-no-render-log` |

This is the discriminator the round-1 `firstTimedRequestInProcess` flag was
supposed to be and could not be.

**2. One genuine cold instance was captured.** `processAgeMs = 888.7 ms`,
render total **871.4 ms** against a warm median of 185 ms:

```
render_enter           +0.1     flow_quota_resolved   +533.9
flow_cookie_checked    +8.8     flow_gate_done        +534.5
flow_rpcs_issued       +9.4     session_reads_resolved+535.0
flow_auth_verified   +491.7     page_reads_done       +870.8
flow_flowrpc_resolved+491.8     page_reads_all_done   +871.2
```

Read against the warm traces, the cold instance pays roughly:

- **+8.4 ms** just to read the cookie (`flow_cookie_checked` +8.8 vs +0.4)
- **+420 ms** on GoTrue verification (+491.7 vs ~50–70)
- **+430 ms** on the same RPC that returns in ~60 ms warm
- **+280 ms** on the page's own reads (336 ms vs ~55 ms)

So a cold instance's *server-side* render is ~871 ms versus ~185 ms warm, and the
whole of the round-1 optimisation is still in effect on it — `session_reads_resolved`
is again only **0.5 ms** after `flow_gate_done`. The profile hand-off does not
depend on a warm cache.

This is a single observation, not a distribution. The idle series exists to give
a sample count; p95 over one sample is meaningless and is not reported.

**What still cannot be seen.** `processAgeMs` starts when *our* module is
evaluated. Image pull and lambda boot happen before that and are inside no field
this project can emit. The ~2.45 s figure therefore remains **undecomposed**; the
871 ms above is the server-side render, not the cold start.

### The cold path, finally reproduced: 15 minutes of idle

Vercel scales the function to zero after roughly 15 minutes of inactivity, and
the route goes back to ~3 s when it does. Four samples, 15-minute gaps:

| # | idle before | TCP | TLS | first byte | complete |
|---|---|---|---|---|---|
| 1 | 0 s | 140.9 ms | 80.6 ms | 932.7 ms | **965.2 ms** |
| 2 | 900 s | 141.6 ms | 89.0 ms | 2938.3 ms | **3001.4 ms** |
| 3 | 900 s | 156.1 ms | 102.4 ms | 3157.7 ms | **3294.1 ms** |
| 4 | 900 s | 123.9 ms | 104.1 ms | 3013.2 ms | **3242.5 ms** |

n=4, median 3001.4 ms, max 3294.1 ms. p95 over four samples is not meaningful
and is not quoted.

**The penalty is entirely server-side, and that is now established rather than
assumed.** Connection setup is *identical* across the boundary — TCP 124–156 ms
and TLS 81–104 ms whether the instance was warm or cold. A cold DNS/TCP/TLS
handshake would show up here. It does not.

So of the ~3.0 s cold request, ~230 ms is connection setup and **~2.77 s is
everything after the handshake**, against ~745 ms for the same stretch when warm.
That ~2.0 s of added server-side time is the quantity `next.config.js` records as
the 2.45 s cold figure, and the order of magnitude now matches.

### Cold start, properly decomposed (supersedes the two "not decomposed" notes above)

Two tool defects were found while collecting this and are worth recording,
because both produced *silently wrong* numbers rather than errors:

1. The log export carried a UTF-8 BOM (Windows PowerShell `Set-Content`), which
   landed on the first line and dropped that request's render data.
2. Vercel returns log content in **two shapes**: a bare `{ message }` line, and a
   grouped `{ message: "", logs: [{ message }] }` request summary. The parser
   read only the first. Every COLD sample came back in the second shape, so 3 of
   4 cold requests were being reported as "no render log" while the data sat in
   the file unread.

Both are fixed in `scripts/classify-lifecycle.mjs`, which now parses both shapes,
strips a BOM, and **prints a warning rather than dropping unparseable lines
quietly**. A measurement tool that loses data silently is worse than one that
fails.

**Result — 4 samples, 15-minute idle gaps, 3 independent cold starts:**

| # | class | processAgeMs | firstTimed | edge | render | unexplained | first byte | complete |
|---|---|---|---|---|---|---|---|---|
| 1 | warm-consistent | 291 739 | false | 327 | 287 | 351 | 933 ms | **965 ms** |
| 2 | **cold-consistent** | **762** | true | 473 | 750 | 1778 | 2938 ms | **3001 ms** |
| 3 | **cold-consistent** | **889** | true | 685 | 877 | 1732 | 3158 ms | **3294 ms** |
| 4 | **cold-consistent** | **969** | true | 598 | 958 | 1686 | 3013 ms | **3243 ms** |

n=3 cold, median 3243 ms, min 3001 ms, max 3294 ms. p95 over three samples is
not meaningful and is not quoted.

**All three cold samples agree on two independent signals** — `processAgeMs`
under 5 s *and* `firstTimedRequestInProcess: true`. They coincided here. They do
not always coincide (a warm instance serving its first *timed* request reports
`true` as well), which is why `processAgeMs` is the discriminator and the flag
alone is not. Where the two agree, the reading is solid.

**Where the extra ~2.1–2.3 s goes** (vs the warm sample):

| component | warm | cold | delta |
|---|---|---|---|
| connection setup (TCP+TLS) | 221 ms | ~250 ms | **~0 — unchanged** |
| edge middleware | 327 ms | 473–685 ms | +150…360 ms |
| render (server work) | 287 ms | 750–958 ms | +460…670 ms |
| **unexplained (platform init)** | 351 ms | 1686–1778 ms | **+1335…1427 ms** |

So roughly **60% of the cold penalty is platform initialisation that no field in
this project can observe** — it completes before our code loads. About 25% is a
slower render and ~15% a slower Edge middleware. The Edge middleware having its
own cold cost was not expected and only became visible here.

**The round-1 optimisations still work cold** — this is the important part:

| phase | cold #2 | cold #3 | cold #4 | warm |
|---|---|---|---|---|
| `flow_cookie_checked` | 11.0 | 11.0 | 10.9 | 0.4 |
| `flow_auth_verified` | 565.1 | 656.7 | 637.6 | 111.0 |
| `flow_gate_done` | 626.4 | 701.7 | 687.9 | 209.4 |
| `session_reads_resolved` | 627.1 | 702.4 | 688.6 | 209.5 |
| `page_reads_done` | 749.4 | 876.4 | 957.3 | 286.9 |
| `page_reads_all_done` | 750.0 | 877.0 | 957.8 | 287.2 |

- `session_reads_resolved − flow_gate_done` is **0.7 / 0.7 / 0.7 ms** cold
  (0.1 ms warm). The PERF-038 hand-off costs nothing on a cold instance — it
  saves the 60–100 ms RPC it replaced, cold or warm.
- `page_reads_all_done − page_reads_done` is **0.6 / 0.6 / 0.5 ms** cold.
  PERF-039 holds.
- `flow_cookie_checked` at ~11 ms vs 0.4 ms warm is the first visible trace of
  module initialisation inside our own code — about 10 ms of it.

**Claim status.** The 2.45 s cold figure is now **reproduced and decomposed**,
but it is NOT shown to be improved by any of this work: these measurements
describe the current build only, and no before/after cold comparison was run.
The warm-path A/B (median −20.8% / −23.3%, p<0.0001) remains the only
before/after evidence, and it is warm.

---

## Final verification pass — security and redirect validation

### Redirect validation: verified, one latent hardening applied

`isSafeRedirectPath()` is the single boundary every `?redirect=` consumer trusts.
Checked directly against real browser-normalisation tricks:

| input | verdict |
|---|---|
| `/feed`, `/settings/billing?intent=creator` | ALLOW |
| `//evil.example` | BLOCK |
| `/\evil.example` | BLOCK |
| `/\/evil.example` | BLOCK |
| `https://evil.example` | BLOCK |
| `evil.example` | BLOCK |
| `evil.example/@home`, `/@evil` | BLOCK |

Every consumer re-validates rather than trusting the producer: `LoginForm`,
`/login/mfa`, the auth callback, `mfa-actions`, `postAuthDestination`, and the
server-rendered `/login` page (which additionally runs an allowlist,
`isPublicPath`). **No open redirect.**

The guard had **no test of its own** — only indirect coverage through
`flow/state.test.ts`. Added `src/lib/redirect.test.ts` (7 tests).

Writing it surfaced a real latent defect: `isSafeRedirectPath` **threw** on
non-string input instead of failing closed. All six current call sites coerce or
type-guard first, so it was unreachable today, but a guard on a security
boundary should not be one refactor away from turning a hostile `?redirect=`
into a 500 instead of a harmless `/feed`. Fixed with a `typeof` check that
changes no behaviour for any string.

Note for review: `src/lib/routes.ts` still uses a *weaker* inline check
(`startsWith("/") && !startsWith("//")`) rather than the shared guard. It is not
exploitable — both downstream consumers re-validate — but it is a divergence
worth collapsing. Left unchanged here: it is not a confirmed defect.

### Live adversarial probes (preview deployment)

`scripts/security-probe.mjs` asserts on real responses, not source:

- 7 protected routes as a guest (`/settings`, `/saved`, `/activity`, `/upload`,
  `/profile`, `/settings/billing`, `/settings/security`) → all 307 to
  `/login?redirect=…`; every body (~25 KB each) scanned clean for the test
  account's email, user id, access/refresh token and Supabase project ref.
- 4 invalid sessions (garbage, empty, empty-payload, structurally valid with a
  forged signature) → all 307, no identity material in any body.
- Forged `x-gn-timing-on: 1` + `x-gn-timing: 1` + attacker-chosen
  `x-gn-rid` → no timing payload returned to the caller.

The probe counts a **zero-byte response as a failure**, not a pass. An earlier
version of the harness reported "no private data in body" against empty bodies,
which is a vacuous green; that is now impossible.

### Cross-request isolation, verified live

`scripts/concurrency-probe.mjs`, 12 simultaneous authenticated requests:

- 12/12 HTTP 200
- 12/12 unique `x-gn-rid`
- **12 distinct duration vectors across 12 responses** — each response carried
  its own measurements, which is precisely what the round-1 leak destroyed
- no negative durations, all headers well-formed

This is the PERF-041 regression check at the layer unit tests cannot reach: the
store is not merely keyed correctly in theory, it holds under real concurrency.

---

## Final verification pass — E2E triage

`npm run test:e2e` against the working tree: **124 passed, 16 failed** (32.1 min).
Every failure was re-run against a pristine `git archive HEAD` checkout to
separate "caused by this work" from "already broken".

| # | spec | working tree | pristine HEAD | verdict |
|---|---|---|---|---|
| 4 | `consent.spec.ts` (banner block) | fail | **fail** | pre-existing |
| 4 | `creator-elite.spec.ts` | fail | **fail** | pre-existing (DB) |
| 1 | `creator-capability.spec.ts` | fail | **fail** | pre-existing (DB) |
| 1 | `deals.spec.ts` | fail | **fail** | pre-existing (DB) |
| 4 | `onboarding-hashtags-oauth.spec.ts` | fail | **fail** | pre-existing — **FIXED** |
| 1 | `upload-gate.spec.ts` (gn_authed) | fail | **fail** | pre-existing |
| 2 | `video.spec.ts`, `upload-gate` | fail | n/a | **self-inflicted** (dev server killed mid-run), pass on re-run |

### Fixed: onboarding was impossible to complete

`.au-skipBtn::after` is an invisible `position: absolute; inset: -6px` tap-target
expansion. `.au-skipBtn` had **no `position`**, so the pseudo-element resolved
against the nearest positioned ancestor — `.au-onboardingMain`, which is
`position: relative` and covers the whole viewport. The "tap target" was
therefore a full-screen invisible layer that intercepted every pointer event.

Playwright, trying to click Next:

```
<button type="button" class="au-skipBtn">Skip</button> … intercepts pointer events
```

…retried for 180 s and timed out. A real user on a real device could not advance
past the first onboarding slide. Introduced in `e5eaf060` (2026-10-04, "touch
targets"), so it shipped and predates all PERF work.

Fix: `position: relative` on `.au-skipBtn` (`src/features/auth/auth.css`), plus
`src/features/auth/onboarding-skip-tap-target.test.ts` pinning the relationship
between the positioned base and the inset pseudo-element.

Verified in the browser: pristine HEAD → 180 s timeout with the intercept error;
with the fix → **1 passed (44.4 s)**, and the whole spec **11 passed (1.8 min)**.

A stylesheet assertion is the correct level here: happy-dom performs no
hit-testing, so no DOM test could have caught this.

### Not fixed (pre-existing, out of scope)

- **`upload-gate` gn_authed** — identical on pristine HEAD.

False positive found and deliberately NOT "fixed": `.fn-product-cta::after` is
also absolute with an unpositioned base, but that is a **deliberate
stretched-link** — it must anchor to `.fn-product-card` so a tap anywhere on the
card opens the product. `VideoSlide.memo.test.tsx` pins exactly that
arrangement. Adding `position: relative` there would break card taps.

---

## Second verification pass — the "pre-existing DB failures" were real product bugs

The first pass classified five failing suites as "pre-existing, environmental,
out of scope". That classification was wrong. Re-running them against a live
database and reading the actual SQLSTATE showed four independent defects, all of
which broke a shipped feature for real users, and none of which were caused by
the PERF work:

| suite | symptom | actual cause |
|---|---|---|
| `creator-elite` (4) | 500 on every Elite decision | `EliteGrant.id` is `uuid`, four functions compared it to a `text` parameter |
| `creator-elite` (accept) | `plan fields are protected` | `protect_user_plan` only allowed `service_role`, but accept must run in the user's session |
| `creator-capability` (1) | 500 on `create-upload` | `.select("id")` on `VideoUpload`, which has no `id` column |
| `deals` (1) | 403 then 500 on `POST /api/deals/new` | `DealSlot.id` never supplied; `DealCategory` ships empty |
| `consent` (4) | banner never renders for guests | guest early-return skipped `statusSync` |

### 1. Elite: `uuid = text` (42883) — `202610190001`

`EliteGrant.id` is `uuid` (line 145 of `202610170001_elite_grant.sql`), but
`decide_elite_request`, `accept_elite_offer` and `decline_elite_offer` declared
their id parameter as `text` and compared the two directly:

```sql
select * into v_row from public."EliteGrant" where id = p_id for update;
```

Postgres has no `uuid = text` operator, so every call failed. This was never a
missing migration — the migration was applied and the functions existed. They
were simply unreachable. It went unnoticed because `submit_elite_request` and
`get_my_elite_grant` never touch the id column, so *requesting* a grant worked
and only *deciding* one failed.

Fixed with a body-level cast into a `uuid` local, deliberately not a signature
change: every caller (the creator route, the admin route, both generated types
files) passes a string, and changing the parameter type would create a new
overload and leave stale callers resolving the old, broken body.

### 2. Elite: the plan-protection trigger blocked its own sanctioned writer — `202610190002`

With (1) fixed, accepting an offer failed differently: `P0001: plan fields are
protected`.

`protect_user_plan()` permits a plan change only when
`auth.role() = 'service_role'`. But `accept_elite_offer()` is granted to
`authenticated` and **must** run in the user's session — it authorises the caller
with `auth.uid()` before switching the plan. So the one code path whose entire
purpose is to end a paid plan could never write it.

Checking `current_user` inside the trigger is not a fix: `protect_user_plan` is
itself `SECURITY DEFINER` (owned by `postgres`), so `current_user` is `postgres`
for every caller including a direct PostgREST `UPDATE` — that check would disable
the protection entirely.

The fix is an explicit, transaction-scoped handshake. `accept_elite_offer` sets
`app.plan_write_ok = '1'` with `is_local = true` immediately around its
`apply_plan_event` call and clears it again; `protect_user_plan` honours that flag
in addition to the existing `service_role` path. The invariant that
`apply_plan_event` is the only plan writer is preserved: no role has EXECUTE on
it except `postgres` and `service_role`, no other client-facing RPC sets the flag,
and a client cannot set a GUC through PostgREST.

Verified both directions: the sanctioned path returns
`{"ok": true, "status": "ACTIVE"}`, and a real `authenticated` session attempting
a direct `update "User" set plan = 'ELITE'` still gets `plan fields are protected`.

### 3. Upload was broken for every user — `VideoUpload` has no `id`

`POST /api/videos/create-upload` counted the daily cap with:

```ts
.from("VideoUpload").select("id", { count: "exact", head: true })
```

`VideoUpload` is keyed by `guid`; there is no `id` column. PostgREST validates the
column list even for a `HEAD`/count request, so the call failed with an
empty-message `PostgrestError`, the route threw, and **every upload by every user
answered 500** before the entitlement gate could run.

Regression from `f429fd16` (2026-10-12), which correctly switched the query from
`Video` to `VideoUpload` (the RPC counts sessions, not published rows) but left
`.select("id")` behind. Fixed to `.select("guid")`; the count is unaffected by
which column is named.

The E2E assertion had been written to accept either 200 or 500 for this route,
because a stale Bunny key was assumed to be the only 500 source — which is
exactly how a total upload outage stayed invisible.

### 4. Deal posting was broken for every brand — two causes — `202610190003`

`POST /api/deals/new` answered `403 DEAL_LIMIT_REACHED` and then `500
SLOT_RESERVATION_FAILED` for a correctly-configured paying brand:

- **`DealSlot.id` has no default.** `reserve_deal_post()` inserted
  `("categoryId", "brandId", "status", "reservedAt")` while `DealSlot.id` is
  `text NOT NULL` with `column_default = null`, raising
  `23502: null value in column "id"`. This is the branch taken by every brand
  that has no pre-provisioned `AVAILABLE` slot — on a fresh install, every brand.
- **`DealCategory` ships empty.** The route defaults to slug `"main"` when the
  request carries no category, and the RPC resolves that slug against
  `DealCategory WHERE "isActive" = true`. With zero rows the RPC returned null,
  which the route reports as quota exhaustion — indistinguishable from a genuine
  cap. Seeding the documented default is part of making the documented default
  work.

The RPC now mints the slot id (`gen_random_uuid()::text`, matching how the rest of
the schema treats these text ids) and the migration seeds `main` idempotently.

### 5. Consent: guests were never asked

`PreferencesDialog` refuses to render until `stateResolved` is true, which requires
`legalStatus !== undefined`. The provider's sync effect returned early for guests:

```ts
if (!hasSessionCookie()) return;   // skipped statusSync too
```

so `legalStatus` stayed `undefined` forever and a first-time visitor was never
shown the consent dialog — it only ever appeared for signed-in users. The early
return existed for a good reason (`/api/legal/status` answers 401 without a
session, so a guest visit would fire a guaranteed-401 request on every page load),
but it was drawn one line too wide.

Fixed by gating only the two genuinely session-scoped calls (consent rows and
local→server mirroring) on `hasSession`, and resolving a guest's status locally to
`{ status: null }`. A guest has no per-user acceptance obligations, so an empty
status is the correct value — and no request is fired, preserving the reason the
early return existed.

The endpoint itself is unchanged: `GET /api/legal/status` still 401s without a
session, and `anon` still has no EXECUTE on `get_my_legal_status` (that function
reads `auth.uid()` and returns null without one, so granting it would widen the
surface for no benefit).

### Result

All five suites pass: `creator-elite` 4/4, `creator-capability` 2/2, `deals` 8/8,
`consent` 9/9. The `creator-elite` teardown was also corrected — it deleted from
`PlanEvent`, which is append-only (`tr_plan_event_immutable` refuses `DELETE` even
for `service_role`) and has no FK to `User`, so the delete only produced a
teardown error *after* the assertions had passed. It now leaves the immutable
ledger alone and says why.

### 6. `upload-gate`: the test waited for a request the app stopped making

The last failure was a stale assertion, not a product defect. The I1 test pins
that the JS-invisible HttpOnly session cookie still drives the client gate
through the `gn_authed` presence marker — and those assertions passed:

```
expect(jar).not.toContain(session.name)   // real session invisible to JS
expect(jar).toContain("gn_authed=1")      // middleware stamped the marker
```

The final assertion then waited for a **browser** request to
`/rpc/get_unread_notification_count`. Commit `9efea7e7` (2026-10-08) had already
moved that call server-side:

```ts
// before — browser talks to PostgREST
const { data } = await client.rpc("get_unread_notification_count");
// after — browser calls a route handler, the RPC runs on the server
const res = await fetch("/api/notifications/unread", { cache: "no-store" });
```

so no such browser request can ever occur again and the `waitForRequest` resolved
to `null` regardless of the marker. Retargeted to the route the client actually
calls; the marker still gates whether it fires at all, which is the finding. 5/5.

### Final state

`npm run test:e2e`: **139 passed, 1 failed → 140 passed, 0 failed.** Every one of
the 16 original failures is accounted for: 5 product defects fixed (10 tests), 1
onboarding defect fixed (4 tests), 1 stale fixture fixed (1 test), 1 stale
assertion fixed (1 test). No assertion was weakened, no test skipped, and no
baseline updated.

