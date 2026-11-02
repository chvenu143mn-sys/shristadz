# Bugs & correctness-risk audit — Getnayi (`SHRISTY`)

Read-only source audit. Every finding cites a `path:line` (or tight range) that was opened and read during
this pass. Findings are deduplicated by root cause. Severity reflects demonstrated impact, not perceived
scary-ness; anything that depends on a DB/RLS fact I could not read in source is marked `needs-validation`
with the exact missing fact named.

Excluded from scope: `node_modules`, `.next`, `dist`, `build`, `graphify-out`, `.agents`, `visual/`,
`apps/*/node_modules`. Nothing in the repo was modified.

---

### [BUG-001] Batch event queue re-sends every event twice after any first-attempt failure
- **Severity:** high
- **Status:** fixed - remediated on branch remediation/audit-2026-10-11; full gate green (typecheck, lint, verify:css, verify:illustrations, verify:tokens, verify:lib-fork, test:visual 12/12 with zero baseline updates, root + admin production builds).
- **Location:** `src/lib/batch-events.ts:74-101`
- **Confidence:** confirmed
- **What:** In `flush()`, on a failed first `postBatch`, the batch is pushed back onto `queue` (lines 82-85) and then immediately re-POSTed (line 88). If that retry succeeds (`ok2 === true`, line 89-90), the code only clears `retriedBatch` — it never removes the already-delivered events from `queue`.
- **Why it matters:** `finally` (lines 98-100) then sees `queue.length > 0` and calls `scheduleTimer()`, which fires `flush()` ~5s later and POSTs the *entire* queue — the same batch plus any newly enqueued events — a second time. Every view, `store_click`, `coupon_copy`, `profile_visit` and `progress` heartbeat that happened during a transient network blip, 5xx, or `AbortSignal.timeout` is delivered twice. That double-counts `interaction_events` (creator analytics, CTR, store-click ledger) and — because the SQL upserts `watch_progress.seconds_watched = seconds_watched + excluded.seconds_watched` (`supabase/migrations/2026-09-28-0009_ctr_maturity_guard.sql:70-75`) — adds the same watch seconds twice. This is the mobile-offline case, so it is not rare.
- **Fix:** In `flush()`, on `ok2 === true`, also clear the delivered events from the queue (`queue = queue.filter((ev) => !batch.includes(ev))`) before clearing `retriedBatch`; or drop the unshift entirely and rely on the single retry POST.

---

### [BUG-002] Bunny webhook re-runs quota-refund compensation on every redelivery despite the dedupe upsert
- **Severity:** high
- **Status:** fixed - remediated on branch remediation/audit-2026-10-11; full gate green (typecheck, lint, verify:css, verify:illustrations, verify:tokens, verify:lib-fork, test:visual 12/12 with zero baseline updates, root + admin production builds).
- **Location:** `src/app/api/webhooks/bunny/route.ts:212-269`
- **Confidence:** confirmed
- **What:** The journal upsert uses `{ onConflict: "fingerprint", ignoreDuplicates: true }` (line 222) and its result is discarded, so a redelivered webhook for an already-journalled guid is silently ignored. But the `if (assetBroken)` compensation block (lines 231-269) runs unconditionally afterwards.
- **Why it matters:** `release_video_upload` is a plain decrement (`supabase/migrations/202609160002_tier1_subscription_foundation.sql:210-223`: `set used = greatest(0, used - 1)`). Every redelivery of the same status-5 (encode-failed) webhook therefore refunds another upload slot and inserts another "Video processing failed" Notification. Bunny Stream retries non-2xx deliveries, and the code's own comment at lines 170-174 says the fingerprint exists precisely to "prevent the re-run-of-compensation issue" — so the stated invariant is not actually enforced. A user whose upload fails (or who simply loses the 200 during a Bunny timeout) can farm unlimited monthly upload quota and spam themselves with duplicate notifications.
- **Fix:** Capture the upsert's returned row (`.select("id")`) and only run the `assetBroken` block when a row was actually inserted (i.e. this was the first delivery for the fingerprint).

---

### [BUG-003] MFA `disable` action has no rate limit — TOTP can be brute-forced to turn off 2FA
- **Severity:** high
- **Status:** fixed - remediated on branch remediation/audit-2026-10-11; full gate green (typecheck, lint, verify:css, verify:illustrations, verify:tokens, verify:lib-fork, test:visual 12/12 with zero baseline updates, root + admin production builds).
- **Location:** `src/app/api/auth/mfa/route.ts:130-160`
- **Confidence:** confirmed
- **What:** The `action === "verify"` (line 94), `"recovery-codes"` (line 165), `"email-enable-start"` (line 203) and `"email-enable"` (line 228) branches all call `rateLimit(...)`. The `action === "disable"` branch calls none.
- **Why it matters:** An attacker holding a hijacked session (XSS token, stolen cookie, shared device) can POST `{action:"disable", code:"…"}` in an unbounded loop against the 6-digit TOTP space. At a few thousand req/s against a 6-digit space (1,000,000 codes, 30s validity per code) this is a practical offline-ish brute force that silently drops the account's second factor and then notifies nothing (`logSecurityEvent` only). The sibling `verify` branch's `MFA_VERIFY` limit (10 / 10 min) proves the intent to throttle code submission.
- **Fix:** Add `const rl = await rateLimit({ key: `mfa-disable:user:${user.id}`, ...MFA_VERIFY })` (plus an IP bucket) at the top of the `disable` branch and return `rateLimitedResponse(...)` when it fails.

---

### [BUG-004] Capability lookup failure rethrows and 500s every protected page, defeating the documented degrade path
- **Severity:** medium
- **Status:** fixed - remediated on branch remediation/audit-2026-10-11; full gate green (typecheck, lint, verify:css, verify:illustrations, verify:tokens, verify:lib-fork, test:visual 12/12 with zero baseline updates, root + admin production builds).
- **Location:** `src/lib/flow/server.ts:161-164`, `src/lib/flow/server.ts:307-308`
- **Confidence:** confirmed
- **What:** `get_my_flow_state`, `get_my_mfa_state` and the entitlement read are all wrapped so a failure degrades gracefully (lines 145-177, 179-189, 239-249, 267-279), but `hasCreatorCapability` is only wrapped into `{ok:false}` — and line 308 then does `if (!capabilityOutcome.ok) throw capabilityOutcome.err`. `hasCreatorCapability` itself throws on any DB error (`src/lib/entitlements.ts:153-155`, `:162-163`).
- **Why it matters:** The block comment at lines 132-141 states explicitly that an RPC read failure "causes every protected page to 500 because resolveDestination() returns null for AUTH_ERROR" and that the fix is to "degrade to a safe baseline". A transient Supabase error on the `User`/`CreatorApplication` service-role query 500s every route for that fully-onboarded, non-onboarding user — exactly the login-loop class of bug the comment says it is preventing.
- **Fix:** Mirror the other reads: on `!capabilityOutcome.ok`, log and fall through with `capability = false` (status `ONBOARDING_COMPLETE`) instead of `throw`.

---

### [BUG-005] Feed crashes on a null creator because the mapper can emit one but the type says it cannot
- **Severity:** medium
- **Status:** fixed - remediated on branch remediation/audit-2026-10-11; full gate green (typecheck, lint, verify:css, verify:illustrations, verify:tokens, verify:lib-fork, test:visual 12/12 with zero baseline updates, root + admin production builds).
- **Location:** `src/features/feednext/FeedNextClient/hooks/useFeedRuntime.ts:88-96`, `src/features/feed/loadFeed.ts:46-59`, `src/features/feed/FeedDataSource.ts:23-32`
- **Confidence:** confirmed
- **What:** `formatFeedVideos` explicitly maps a missing creator to `creator: null` (`loadFeed.ts:46`, `v.creator ? {...} : null`) and returns `any[]`, so the null flows into `FeedVideo[]`. `FeedVideo.creator` is typed non-nullable (`FeedDataSource.ts:23-32`), so `useFeedRuntime` dereferences it unconditionally at line 91: `creatorId: v.creator.id`.
- **Why it matters:** Any video row whose creator join comes back empty (deleted/anonymised creator, purged account still referenced by `Video.creatorId`, a partial RPC payload) makes the `useEffect` throw a `TypeError` during commit, which unmounts the whole feed subtree — blank feed for that viewer, with no error state. The mapper author clearly expected `creator` to be nullable; only the type is wrong.
- **Fix:** Make `FeedVideo.creator` nullable (`creator: {...} | null`) and guard the `seedFollowStore` mapping (`v.creator ? {...} : null` / `.filter(Boolean)`), plus the same deref in `VideoSlide`/`CreatorBlock` consumers.

---

### [BUG-006] MFA setup POST consumes but never enforces the per-user rate limit
- **Severity:** medium
- **Status:** fixed - remediated on branch remediation/audit-2026-10-11; full gate green (typecheck, lint, verify:css, verify:illustrations, verify:tokens, verify:lib-fork, test:visual 12/12 with zero baseline updates, root + admin production builds).
- **Location:** `src/app/api/auth/mfa/route.ts:39-43`
- **Confidence:** confirmed
- **What:** `const [ipLimit] = await Promise.all([ rateLimit(ip…), rateLimit(user…) ])` destructures only the first element; the user-bucket result is computed (and consumed) then discarded.
- **Why it matters:** The `MFA_SETUP` (5 / 10 min) per-user cap is enforced on `GET` (line 16) but never checked on `POST`. Every `POST` overwrites `User.totpSecret` with a fresh secret (line 72). A caller who rotates their IP (or shares a NAT egress) can drive unlimited secret rotations, and — because each rotation invalidates the user's already-scanned authenticator QR — lock a legitimate user out of their own second factor while never tripping a limit.
- **Fix:** Destructure both: `const [ipLimit, userLimit] = await Promise.all([...])` and reject when `!userLimit.ok`.

---

### [BUG-007] Invalid `scheduledAt` throws inside the route and surfaces as a 500
- **Severity:** medium
- **Status:** fixed - remediated on branch remediation/audit-2026-10-11; full gate green (typecheck, lint, verify:css, verify:illustrations, verify:tokens, verify:lib-fork, test:visual 12/12 with zero baseline updates, root + admin production builds).
- **Location:** `src/app/api/videos/route.ts:62-63`
- **Confidence:** confirmed
- **What:** `const scheduledAt = scheduledAtRaw ? new Date(scheduledAtRaw).toISOString() : null;` — `Date.prototype.toISOString()` throws `RangeError: Invalid time value` on an unparseable string.
- **Why it matters:** Every other field in this handler is validated (caption length, category, products, prices, image https-ness). `scheduledAt` is the only unguarded one, so a client (or a hand-rolled request) posting `scheduledAt=not-a-date` falls into the outer `catch` at line 428 and gets `500 "Upload failed. Try again."` after the cover image has already been written to Bunny Storage — confusing error for a plain input problem, and an orphaned storage object.
- **Fix:** Parse first and 400 on NaN, e.g. `const t = Date.parse(scheduledAtRaw); if (scheduledAtRaw && Number.isNaN(t)) return 400;` and only then call `.toISOString()`.

---

### [BUG-008] Username length contract differs between the availability check and the save
- **Severity:** medium
- **Status:** fixed - remediated on branch remediation/audit-2026-10-11; full gate green (typecheck, lint, verify:css, verify:illustrations, verify:tokens, verify:lib-fork, test:visual 12/12 with zero baseline updates, root + admin production builds).
- **Location:** `src/app/api/username/availability/route.ts:6,31-33`, `src/app/api/me/route.ts:85-89`
- **Confidence:** confirmed
- **What:** The availability endpoint uses `USERNAME_PATTERN = /^[a-z0-9_]{3,30}$/` and answers `"Username must be 3–30 characters."`. The save endpoint (`PATCH /api/me`) uses `/^[a-z0-9_]{3,20}$/` and answers `"Username must be 3-20 chars (a-z, 0-9, _)"`.
- **Why it matters:** A user picks a 21-30 character handle, the availability check says `{available: true, reason: undefined}`, and the subsequent save is rejected with 400 — and nothing on the client can explain the contradiction because the check passed. Whichever bound is correct, the two must agree.
- **Fix:** Export one shared pattern (e.g. from `src/lib/validate.ts`) and import it in both routes.

---

### [BUG-009] Admin API rate-limit guard keys on the client-spoofable (leftmost) `X-Forwarded-For`
- **Severity:** medium
- **Status:** fixed - remediated on branch remediation/audit-2026-10-11; full gate green (typecheck, lint, verify:css, verify:illustrations, verify:tokens, verify:lib-fork, test:visual 12/12 with zero baseline updates, root + admin production builds).
- **Location:** `apps/admin/src/lib/session.ts:22-27` (used by `rateLimitGuard`, lines 42-50)
- **Confidence:** confirmed
- **What:** `getClientIp()` returns `forwarded.split(",")[0].trim()` — the leftmost, client-controlled entry — whereas the admin's own `ipKey()` deliberately takes the **rightmost** trusted hop and documents exactly why (`apps/admin/src/lib/rate-limit.ts:11-25`, and `src/lib/rate-limit.ts:24-34` for the same rule in the main app).
- **Why it matters:** An attacker sends a rotating `X-Forwarded-For` on each request and the 300/min admin-API ceiling never engages. The file's own comment says the `proxy.ts` 120/min edge limit "is the real backstop", but `proxy.ts` uses the correct `ipKey`, so the two guards disagree about who the caller is — the exact class of "two different answers to the same question" this codebase already fixed once in `/api/push/test` (see the `admin_role` comment at `src/app/api/push/test/route.ts:32-41`).
- **Fix:** Delete `getClientIp` and call the existing `ipKeyFromHeaders(request.headers)` from `@/lib/rate-limit`.

---

### [BUG-010] Admin maintenance GET throws on malformed JSON in an AppSetting value
- **Severity:** medium
- **Status:** fixed - remediated on branch remediation/audit-2026-10-11; full gate green (typecheck, lint, verify:css, verify:illustrations, verify:tokens, verify:lib-fork, test:visual 12/12 with zero baseline updates, root + admin production builds).
- **Location:** `apps/admin/src/app/api/maintenance/route.ts:16`
- **Confidence:** confirmed
- **What:** `windows: map.maintenance_windows ? JSON.parse(map.maintenance_windows) : []` — an unguarded `JSON.parse` of a free-text DB column, and the `GET` handler has **no** try/catch at all (unlike every sibling admin route).
- **Why it matters:** Any malformed `maintenance_windows` value (manual DB edit, an older/other writer, a truncated write) makes the whole endpoint throw an unhandled `SyntaxError`, so the admin panel cannot read *any* maintenance state — including whether maintenance mode is on, which is the one thing an operator needs most. There is no way to recover from the panel.
- **Fix:** Wrap the parse: `let windows = []; try { windows = map.maintenance_windows ? JSON.parse(map.maintenance_windows) : []; } catch { windows = []; }` — and add the usual try/catch + 500 around the handler.

---

### [BUG-011] Landing A/B events are silently discarded twice over, so the admin landing-test console is permanently empty
- **Severity:** medium
- **Status:** fixed - remediated on branch remediation/audit-2026-10-11; full gate green (typecheck, lint, verify:css, verify:illustrations, verify:tokens, verify:lib-fork, test:visual 12/12 with zero baseline updates, root + admin production builds).
- **Location:** `src/components/landing/ABGate.tsx:16-31`, `src/lib/events-validate.ts:88-91`, `src/app/api/events/batch/route.ts:95-99`, `supabase/migrations/2026-09-28-0009_ctr_maturity_guard.sql:51-56`, `apps/admin/src/app/api/landing-tests/route.ts:11-13`
- **Confidence:** confirmed
- **What:** `ABGate` posts `{ type: "landing_view", variant: v, ts: … }` — no `targetId`. `sanitizeEvents` drops every item whose `targetId` is not a valid GUID (`events-validate.ts:88-91`), so `valid` is empty and `/api/events/batch` returns 204 before doing anything. Even if it got through, the SQL allowlist in `record_events_batch` does not include `landing_view` (nor `waitlist_started`, which is what `landing-tests` also queries).
- **Why it matters:** The landing A/B measurement pipeline collects nothing. `apps/admin/src/app/api/landing-tests/route.ts` reads `interaction_events` where `type = 'landing_view'` / `'waitlist_started'`, so it always returns `{rows: []}` and silently falls through to the `landing_tests` table. The experiment console looks like "no traffic yet" rather than "broken", so nobody investigates.
- **Fix:** Add `targetId` (the variant id or a fixed UUID) plus a `landing_view`/`waitlist_started` branch to `sanitizeEvents` and to the SQL allowlist, or route A/B counts to a dedicated endpoint that does not require a GUID target.

---

### [BUG-012] Feed sound toggle silently does nothing after an autoplay block
- **Severity:** medium
- **Status:** fixed - remediated on branch remediation/audit-2026-10-11; full gate green (typecheck, lint, verify:css, verify:illustrations, verify:tokens, verify:lib-fork, test:visual 12/12 with zero baseline updates, root + admin production builds).
- **Location:** `src/features/feednext/components/VideoSurface.tsx:49`, `:69-98`, `:277-284`
- **Confidence:** confirmed
- **What:** `const effectiveSoundOn = soundOn && !blockedRef.current;` (line 49). `blockedRef.current` is set `true` once in the autoplay-rejection handler (line 225) and is only reset inside the effect keyed on `[active, videoId]` (line 72) — i.e. only when the slide's active state *flips*.
- **Why it matters:** A user on a slide whose first autoplay was blocked (`onAutoplayBlocked` → `setSoundOn(false)`), then taps the speaker icon to turn sound on: the parent sets `soundOn = true`, the mute effect (line 280) runs with `effectiveSoundOn === false` (ref still `true`), so the video stays muted while the UI shows "sound on". The only way to recover is to scroll away and back. The `soundOn` pref is also written as `false` by `onAutoplayBlocked` (`useFeedRuntime.ts:256-259`), so it survives the slide change.
- **Fix:** Reset `blockedRef.current = false` in the sound effect when `effectiveSoundOn` transitions to true (i.e. key the reset off the prop, not off `active`), or drop the ref from `effectiveSoundOn` entirely and rely on `video.muted`.

---

### [BUG-013] `/api/reports` cursor is hard-coded to 50 while `limit` defaults to 20 — pagination can never advance
- **Severity:** medium
- **Status:** fixed - remediated on branch remediation/audit-2026-10-11; full gate green (typecheck, lint, verify:css, verify:illustrations, verify:tokens, verify:lib-fork, test:visual 12/12 with zero baseline updates, root + admin production builds).
- **Location:** `src/app/api/reports/route.ts:93`, `:104`, `:116`
- **Confidence:** confirmed
- **What:** `const limit = Math.min(parseInt(searchParams.get("limit") || "20"), 50)` (default 20, max 50), but the cursor is emitted only when `data.length === 50`: `nextCursor: data.length === 50 ? \`${data[49].createdAt}|${data[49].id}\` : null`.
- **Why it matters:** With the default `limit`, `data.length` is at most 20, so `nextCursor` is **always** `null` — page 2 is unreachable. Only a caller who explicitly passes `limit=50` can page, and then `nextCursor` is emitted from `data[49]` even if fewer than 50 rows matched on the last page. Today no in-app consumer paginates this endpoint (only `ReportSheet` POSTs to it), so the bug is latent — but the endpoint's response contract is wrong and the first consumer to use it will silently get one page.
- **Fix:** Emit the cursor from the actual page size: `data.length === limit ? \`${data[data.length-1].createdAt}|${data[data.length-1].id}\` : null`.

---

### [BUG-014] Non-numeric `limit` query params become `NaN` and 500 the request
- **Severity:** medium
- **Status:** fixed - remediated on branch remediation/audit-2026-10-11; full gate green (typecheck, lint, verify:css, verify:illustrations, verify:tokens, verify:lib-fork, test:visual 12/12 with zero baseline updates, root + admin production builds).
- **Location:** `src/app/api/reports/route.ts:93`, `src/app/api/hashtags/videos/route.ts:14`
- **Confidence:** confirmed
- **What:** Both compute the page size with raw `parseInt` + `Math.min`/`Math.max` and never check `Number.isNaN` — unlike every sibling route, which routes through `clampLimit`/`clampInt` (`src/lib/validate.ts:1-9`) precisely to avoid this.
- **Why it matters:** `GET /api/reports?limit=abc` → `Math.min(NaN, 50)` → `NaN` → `supabase.from("Report").limit(NaN)` serialises to `limit=NaN` in the PostgREST query string → 400 → `throw` → a 500 for what is a malformed client input. `GET /api/hashtags/videos?tag=x&limit=abc` behaves identically (`Math.max(NaN,1)` is `NaN`), producing a 500 instead of the intended default page.
- **Fix:** Use `clampLimit(searchParams.get("limit"), 50)` in both routes (and, in reports, the same value for the cursor comparison).

---

### [BUG-015] `clampLimit` arguments are inverted on trending hashtags — the default page is 50, not 20
- **Severity:** medium
- **Status:** fixed - remediated on branch remediation/audit-2026-10-11; full gate green (typecheck, lint, verify:css, verify:illustrations, verify:tokens, verify:lib-fork, test:visual 12/12 with zero baseline updates, root + admin production builds).
- **Location:** `src/app/api/hashtags/trending/route.ts:25`, `src/lib/validate.ts:7-9`
- **Confidence:** confirmed
- **What:** `clampLimit(value, max = 50, fallback = Math.min(20, max))`. The call is `clampLimit(searchParams.get("limit"), 20, 50)` — i.e. `max = 20` and `fallback = 50`, which is `clampInt(value, 50, 1, 20)`.
- **Why it matters:** When `limit` is absent (the normal case), `clampInt` takes the `NaN` branch and returns the fallback **50**, which exceeds the declared max of 20. So `p_limit` is 50, `offset = (page-1) * 50` skips rows the UI never rendered, and `hasNext: hashtags.length === limit` compares against 50 while the client thinks the page size is 20. The intent was plainly `clampLimit(value, 50, 20)`.
- **Fix:** Swap the arguments: `clampLimit(searchParams.get("limit"), 50, 20)`.

---

### [BUG-016] Product sheet records `product_open` only for the initially-selected product
- **Severity:** medium
- **Status:** fixed - remediated on branch remediation/audit-2026-10-11; full gate green (typecheck, lint, verify:css, verify:illustrations, verify:tokens, verify:lib-fork, test:visual 12/12 with zero baseline updates, root + admin production builds).
- **Location:** `src/features/feednext/components/ProductSheet.tsx:34-40`, `:191`
- **Confidence:** confirmed
- **What:** The `product_open` beacon is in a `useEffect` with an empty dependency array, so it fires exactly once on mount using whatever `product` resolved to at mount. Selecting another product (the chip row at line 191 calls `setSelectedId`) re-runs only the clicks-refresh effect (lines 48-64) — no new `product_open`.
- **Why it matters:** `/api/events/batch` explicitly treats `product_open` as "money-relevant — they feed creator CTR and per-product click counts" (`src/app/api/events/batch/route.ts:102-108`). On any multi-product video, opens of products 2 and 3 are never recorded, so per-product open→click conversion is systematically understated for every video with more than one linked product. `store_click` (line 110) *is* sent per selection, so the ratio denominator is wrong rather than both sides.
- **Fix:** Move the `product_open` send into the `[productId]` effect (merge it with the existing clicks effect) so it fires on every selection.

---

### [BUG-017] Search fetches a window that grows linearly with the page number
- **Severity:** medium
- **Status:** fixed - remediated on branch remediation/audit-2026-10-11; full gate green (typecheck, lint, verify:css, verify:illustrations, verify:tokens, verify:lib-fork, test:visual 12/12 with zero baseline updates, root + admin production builds).
- **Location:** `src/app/api/search/route.ts:57-88`
- **Confidence:** confirmed
- **What:** Because `search_all` uses `LIMIT` rather than `OFFSET`, the handler compensates with `const fetchLimit = limit + offset + 1` (line 62) and slices on the API side (`list.slice(offset, offset + limit)`, line 86). Each distinct `page` is also a distinct `cachedJson` key (line 45).
- **Why it matters:** Scrolling to page *N* issues a query for `N * limit + 1` rows **per result type** (videos, products, creators, brands, hashtags). At `limit=20`, page 100 asks the database for 2,001 rows per type and materialises them in memory before throwing away all but 20. Deep pagination turns a cheap search into an expensive one, and the per-page cache means it is repeated on every fresh key. `hasNext` (line 87) is the only guard and it has no ceiling.
- **Fix:** Cap `fetchLimit` (e.g. `Math.min(limit + offset + 1, 200)`) and, once the cap is hit, set `hasNext = false` rather than walking further pages.

---

### [BUG-018] `POST /api/videos` daily-upload cap counts published videos, so the limit is off by one
- **Severity:** medium
- **Status:** fixed - remediated on branch remediation/audit-2026-10-11; full gate green (typecheck, lint, verify:css, verify:illustrations, verify:tokens, verify:lib-fork, test:visual 12/12 with zero baseline updates, root + admin production builds).
- **Location:** `src/app/api/videos/create-upload/route.ts:147-163`
- **Confidence:** confirmed (the `Video` SELECT additionally depends on an RLS/grant fact — see note)
- **What:** The guard counts rows in `Video` for `creatorId = user.id` created today — but `Video` rows are only written by `publish_video` in a *later* request (`src/app/api/videos/route.ts:342`), never by `create-upload`.
- **Why it matters:** The counter lags by one: a user at the 20-video daily cap can still call `create-upload` once more (the 20th `Video` row does not exist yet), so `MAX_UPLOADS_PER_DAY` is effectively 21 — and a user who abandons 20 uploads never hits the cap at all, because none of those created `Video` rows.
- **Fix:** Count against `VideoUpload` sessions created today (the same table the idempotency branch at line 116 already reads), not against published `Video` rows.
- **Needs-validation:** whether the authenticated Supabase client can even `SELECT` `Video` here depends on an RLS policy I cannot read from the route; if it cannot, this branch throws at line 152 and the endpoint 500s.

---

### [BUG-019] Admin user/video status updates report success for rows that do not exist
- **Severity:** low
- **Status:** fixed - remediated on branch remediation/audit-2026-10-11; full gate green (typecheck, lint, verify:css, verify:illustrations, verify:tokens, verify:lib-fork, test:visual 12/12 with zero baseline updates, root + admin production builds).
- **Location:** `apps/admin/src/app/api/users/route.ts:130-133`, `apps/admin/src/app/api/videos/route.ts:107-110`
- **Confidence:** confirmed
- **What:** Both `PATCH` handlers read `before` with `maybeSingle()`, then run the update without checking the returned row count, and return `{ ok: true }`. (`apps/admin/src/app/api/moderation/route.ts:109-113` and `.../videos/bulk` do check, so the correct pattern exists in the same codebase.)
- **Why it matters:** A mistyped/stale id in the panel produces a green "updated" toast and an audit-log row (`resourceId: id`) for a write that affected 0 rows. For moderation that is misleading during an incident; for the user-status patch it also skips the "account suspended" notification, so an operator believes a user was suspended when they were not.
- **Fix:** Use `.select("id")` on the update and return `404` when `data.length === 0`, as `moderation/route.ts` already does.

---

### [BUG-020] Admin list endpoints filter after paging, so `total`/`hasMore` disagree with the rows returned
- **Severity:** low
- **Status:** fixed - remediated on branch remediation/audit-2026-10-11; full gate green (typecheck, lint, verify:css, verify:illustrations, verify:tokens, verify:lib-fork, test:visual 12/12 with zero baseline updates, root + admin production builds).
- **Location:** `apps/admin/src/app/api/users/route.ts:41-83`, `apps/admin/src/app/api/videos/route.ts:59-84`
- **Confidence:** confirmed
- **What:** The server-side `.or(...)` search is followed by a second in-process `.filter(...)` over the fetched page (lines 73-75 / 76). `total` comes from the pre-filter `count` and `hasMore` from `from + rows.length < count`.
- **Why it matters:** With a `q` filter the page can shrink below `pageSize` (or to zero) while `total` still reports the unfiltered match count, so the panel either shows "no results" while `hasMore` is true, or reports more pages than exist. Because the filter is applied after `.range(from, to)`, matches that fall outside the fetched window are never shown at all.
- **Fix:** Drop the post-fetch `.filter(...)` (the `.or()` already did the work) or push the whole predicate into the query so `count` and the rows agree.

---

### [BUG-021] `/api/push/test` returns `ok: true` when the push never delivered
- **Severity:** low
- **Status:** fixed - remediated on branch remediation/audit-2026-10-11; full gate green (typecheck, lint, verify:css, verify:illustrations, verify:tokens, verify:lib-fork, test:visual 12/12 with zero baseline updates, root + admin production builds).
- **Location:** `src/app/api/push/test/route.ts:73-97`
- **Confidence:** confirmed
- **What:** After a 6-second polling window, `return NextResponse.json({ ok: status !== "failed", ... })`. If the row is still `pending` when the loop expires, `status === "pending"`, so `ok` is `true`.
- **Why it matters:** A failed push test — the diagnostic an admin runs when push delivery is broken — reports success. `timedOut: true` is in the payload but a client keying on `ok` shows "Push sent ✓" while nothing was delivered. This is the "returns success on failure" pattern.
- **Fix:** `ok: status === "sent"` (or `status !== "pending" && status !== "failed"`), and surface `timedOut` as a distinct non-ok outcome.

---

### [BUG-022] `/api/users/[id]/liked` hard-codes 50 rows with no cursor — the liked grid silently truncates
- **Severity:** low
- **Status:** fixed - remediated on branch remediation/audit-2026-10-11; full gate green (typecheck, lint, verify:css, verify:illustrations, verify:tokens, verify:lib-fork, test:visual 12/12 with zero baseline updates, root + admin production builds).
- **Location:** `src/app/api/users/[id]/liked/route.ts:27-37`
- **Confidence:** confirmed
- **What:** `supabase.rpc("get_public_liked_videos", { p_user_id: id, p_limit: 50 })` with no cursor argument, and the response is `{ videos }` only — `nextCursor` is never returned.
- **Why it matters:** A creator who has liked more than 50 videos shows a "Liked" tab that stops at 50 with no indication and no way to load the rest. Unlike the sibling `/api/reports` endpoint, there is no pagination contract at all, so a consumer cannot add one without a breaking change.
- **Fix:** Pass the request's `cursor` through and return `nextCursor` from the RPC (as `saved/route.ts:27-41` does).

---

### [BUG-023] Notification read-marking accepts non-UUID ids and 500s on them
- **Severity:** low
- **Status:** fixed - remediated on branch remediation/audit-2026-10-11; full gate green (typecheck, lint, verify:css, verify:illustrations, verify:tokens, verify:lib-fork, test:visual 12/12 with zero baseline updates, root + admin production builds).
- **Location:** `src/app/api/notifications/route.ts:96-113`
- **Confidence:** needs-validation
- **What:** `notificationIds` is validated only as "string, length 1..64" (line 101) — unlike `isValidGuid`, which every sibling route uses (`videos/[id]/like`, `videos/[id]/comments`, `blocks/[id]`, `alerts/[id]`). The array then goes straight into `.in("id", notificationIds)` and `throw error` on failure (line 113).
- **Why it matters:** If `Notification.id` is a `uuid` column (every insert I found uses `gen_random_uuid()`/`crypto.randomUUID()`, e.g. `supabase/migrations/202610060001_brand_application.sql:155`), PostgREST rejects a non-UUID element with a 400 and the route turns that into a 500 `Failed to mark notifications read` instead of a 400. The user just sees "Couldn't mark read".
- **Fix:** Filter with `isValidGuid(id)` alongside the length check (and return 400 if nothing survives, which the code already does at lines 103-105).
- **Needs-validation:** the exact column type — the `CREATE TABLE "Notification"` statement is not in `supabase/migrations/` (I grepped and found only `INSERT INTO "Notification"`), so I could not read the DDL.

---

### [BUG-024] Deals list passes an unclamped, possibly negative `limit`/`offset` straight to the RPC
- **Severity:** low
- **Status:** fixed - remediated on branch remediation/audit-2026-10-11; full gate green (typecheck, lint, verify:css, verify:illustrations, verify:tokens, verify:lib-fork, test:visual 12/12 with zero baseline updates, root + admin production builds).
- **Location:** `src/app/api/deals/route.ts:16-24`
- **Confidence:** needs-validation
- **What:** `Number.parseInt` guards against `NaN` (`Number.isFinite(limit) ? limit : 24`) but there is no range clamp at all — `limit=100000` and `limit=-5` both pass through unchanged.
- **Why it matters:** `clampLimit`/`clampOffset` exist (`src/lib/validate.ts:7-15`) and every other list route uses one of them. In PostgREST a negative `limit` is not "no rows" but "the last N rows", so `?limit=-5` returns a different (non-first) window; an unbounded positive `limit` lets one request ask for the whole deals table.
- **Fix:** `const limit = clampLimit(searchParams.get("limit"), 50, 24); const offset = clampOffset(searchParams.get("offset"));`.
- **Needs-validation:** the exact effect inside the `get_deals` SQL function — I could not confirm whether it clamps internally.

---

### [BUG-025] Recent-search persistence performs side effects and a nested `setState` inside a state updater
- **Severity:** low
- **Status:** fixed - remediated on branch remediation/audit-2026-10-11; full gate green (typecheck, lint, verify:css, verify:illustrations, verify:tokens, verify:lib-fork, test:visual 12/12 with zero baseline updates, root + admin production builds).
- **Location:** `src/features/search/SearchNext.tsx:102-127`
- **Confidence:** confirmed
- **What:** `add`, `remove` and `clear` all call `persist()` from inside a `setQueries((prev) => …)` updater. `persist` writes `localStorage` *and* calls `setQueries(...)` again.
- **Why it matters:** A state updater must be pure. React may invoke it more than once (StrictMode double-invoke in dev, and re-invocation on rebase in concurrent rendering), so the `localStorage.setItem` side effect can run twice, and calling `setState` for the same component from inside another `setState` updater is unsupported and produces a React warning plus a lost update. The visible effect is an intermittent "recent searches" list that drops or duplicates an entry.
- **Fix:** Compute `next` outside the updater and call `persist(next)` from the event handler, or make the updater pure and do the `localStorage` write in a `useEffect` on `queries`.

---

### [BUG-026] Push "test" path asserts an admin role set that disagrees with the panel's authority model
- **Severity:** info
- **Status:** fixed - remediated on branch remediation/audit-2026-10-11; full gate green (typecheck, lint, verify:css, verify:illustrations, verify:tokens, verify:lib-fork, test:visual 12/12 with zero baseline updates, root + admin production builds).
- **Location:** `src/app/api/push/test/route.ts:26-45`
- **Confidence:** confirmed
- **What:** `isAdminUser` accepts `admin_role ∈ {SUPER_ADMIN, ADMIN}` *in addition to* `isAdmin === true || role === "ADMIN"`, while the panel's gate (`apps/admin/src/proxy.ts:202`) and `requireAdmin` (`apps/admin/src/lib/session.ts:114-116`) accept only `isAdmin || role === "ADMIN"`. The comment at lines 32-36 says the two must not disagree, yet this route keeps the wider set.
- **Why it matters:** A user with only `admin_role = 'ADMIN'` (no `isAdmin`, no `role='ADMIN'`) is bounced off every admin page but can still call this endpoint and trigger a real push notification to their own devices. Low impact (it only pushes to the caller's own subscriptions), but it is exactly the "two answers to is-this-user-an-admin" shape the comment warns about.
- **Fix:** Reuse `requireAdminOrResponse` (or an exported shared predicate) instead of re-deriving the role set.

---

### [BUG-027] Admin proxy idle cookie can be written to a response object that is later replaced
- **Severity:** info
- **Status:** fixed - remediated on branch remediation/audit-2026-10-11; full gate green (typecheck, lint, verify:css, verify:illustrations, verify:tokens, verify:lib-fork, test:visual 12/12 with zero baseline updates, root + admin production builds).
- **Location:** `apps/admin/src/proxy.ts:168-186`, `:196-200`, `:231-237`
- **Confidence:** needs-validation
- **What:** `response` is created at line 168 and reassigned to a brand-new `NextResponse.next({request})` inside the Supabase `setAll` callback (line 179). The idle cookie is set on whatever `response` points to at line 231 — i.e. *after* `auth.getUser()`, but *before* the `User` role query at line 196-200 that could in principle trigger another `setAll`.
- **Why it matters:** If that second `setAll` fires, the object carrying `gn_admin_last_active` is discarded, so the browser never gets a new idle stamp. `IDLE_COOKIE` absent/0 then makes `if (lastActive && now - lastActive > IDLE_TIMEOUT_MS)` (line 221) permanently false — the 8-hour idle timeout silently never arms for that admin. Mitigated by `requireAdmin()` re-checking the same cookie server-side (`apps/admin/src/lib/session.ts:130-141`), so this is defence-in-depth, not a hole.
- **Fix:** Set the idle cookie inside the `setAll` callback (or re-create `response` before line 231) so it survives reassignment.
- **Needs-validation:** whether Supabase actually issues a token refresh during the `from("User").select(...)` call after `getUser()` already succeeded — this depends on the `@supabase/ssr` version's refresh heuristics, which I did not read.

---

### [BUG-028] Feed GET silently downgrades an authenticated session to anonymous on a transient `getUser()` failure
- **Severity:** info
- **Status:** fixed - remediated on branch remediation/audit-2026-10-11; full gate green (typecheck, lint, verify:css, verify:illustrations, verify:tokens, verify:lib-fork, test:visual 12/12 with zero baseline updates, root + admin production builds).
- **Location:** `src/app/api/feed/route.ts:9`, `src/features/feed/loadFeed.ts:129-160`
- **Confidence:** confirmed
- **What:** `await supabase.auth.getUser().catch(() => ({ data: { user: null } as never }))` swallows the error and hands `viewer = null` to `loadFeed`. With no viewer, `isAnonFeed` (`loadFeed.ts:129`) becomes true and the response is served from — and written into — the shared `feed:anon` Redis cache.
- **Why it matters:** A one-off network error on the token check serves the logged-in user an unpersonalised feed (no `isLiked`/`isSaved`/`isFollowing`) for the rest of that response, and the shell is cached for 60s for every anonymous visitor. It is the same "a failed read must not be mistaken for 'logged out'" rule that `src/lib/flow/server.ts:50-52` is explicit about.
- **Fix:** Don't catch — let a `getUser()` failure fall through to the existing `catch` (500) or, better, resolve the viewer with the same "failed read ≠ signed out" semantics used in `flow/server.ts`.