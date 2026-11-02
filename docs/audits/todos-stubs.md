# Axis: Unfinished work, stubs, and dead code — Getnayi

Source-only read audit. All findings verified by opening the cited file:line and
grepping the whole tree for zero importers. `node_modules`, `.next`, `dist`,
`build`, `graphify-out`, `.agents`, `visual/`, `outputs/` excluded from
reference searches except where noted.

---

### [TODO-001] Scheduled-post feature ships a UI + DB column + index but the publishing worker was never built
- **Severity:** high
- **Status:** fixed - remediated on branch remediation/audit-2026-10-11; full gate green (typecheck, lint, verify:css, verify:illustrations, verify:tokens, verify:lib-fork, test:visual 12/12 with zero baseline updates, root + admin production builds).
- **Type:** stub
- **Location:** `src/features/upload/UploadNext/parts/SchedulePicker.tsx:66`, `src/features/upload/UploadNext/index.tsx:46`, `src/app/api/videos/route.ts:370`, `supabase/migrations/202609250005_scheduled_posts.sql:3`, `supabase/migrations/202609250005_scheduled_posts.sql:9`, `src/app/(main)/help/page.tsx:27`
- **What:** A complete scheduling UI (picker, "Schedule post" CTA label, `scheduledAt` form field, `p_scheduled_at` plpgsql param, `Video.scheduledAt` column, and a partial index `idx_video_scheduled_due` built explicitly "for the background job") exists — but the migration's own header says *"A background job (**future cron**) will flip status to PUBLISHED at the scheduled time"*, and that job does not exist. `vercel.json` has only `account-cleanup`, `subscription-reconcile`, `subscription-reminders`. No route, no pg_cron, no SQL function anywhere flips `PENDING` → `PUBLISHED` on `scheduledAt <= now()`.
- **Why it matters:** A creator schedules a post, sees "Scheduled post" + "Schedule for later … appear in your queue", gets the success screen, and is redirected to Settings → Media where the video sits in `PENDING` **forever**. `/help` line 27 makes it a published promise: *"Scheduled posts appear in your queue and publish automatically."* It never publishes automatically. Nothing in the UI warns them. Creator-facing data loss + a false claim in the help center.
- **Fix:** Either (a) add the worker — a `/api/cron/publish-scheduled` handler + `vercel.json` entry running `UPDATE "Video" SET status='PUBLISHED' WHERE status='PENDING' AND "scheduledAt" <= now()` (the index is already there), or (b) until then, remove the picker from `UploadNext/index.tsx:342` and the `/help` FAQ line — do not ship a control that does nothing.

---

### [TODO-002] Admin "API keys" panel is a hardcoded mock that mints a literal fake key
- **Severity:** high
- **Status:** fixed - remediated on branch remediation/audit-2026-10-11; full gate green (typecheck, lint, verify:css, verify:illustrations, verify:tokens, verify:lib-fork, test:visual 12/12 with zero baseline updates, root + admin production builds).
- **Type:** placeholder-content
- **Location:** `apps/admin/src/app/(panel)/api-keys/page.tsx:22`, `:62`, `:68`, `apps/admin/src/components/admin/AdminSidebar.tsx:116`
- **What:** `const apiKeys: ApiKeyRow[] = []` is hardcoded empty. The "Generate key" button just flips local state, and the "generated" key rendered is the string literal `(demo placeholder) gn_live_9f2k_x8q1_mz4p_t7w0_abcd`. The adjacent `Revoke` button's only handler is `onClick={(e) => e.stopPropagation()}`. There is no `/api/api-keys` route in the admin app.
- **Why it matters:** The panel is in the live sidebar next to working panels. An admin clicks "Create key", sees "Copy this key now. It will not be shown again.", copies `gn_live_9f2k_...`, pastes it into Bunny/Supabase, and it silently fails. Worse, the `gn_live_` prefix is indistinguishable from a real credential to anyone skimming logs or screenshots. The page copy actively argues it is "real … not fake", which is the opposite of the truth.
- **Fix:** Delete the page and its sidebar entry until a real `/api/api-keys` route exists, or implement the route against the same `AppSetting`/service-role pattern the other admin panels use. Never render a fake `gn_live_`-prefixed string.

---

### [TODO-003] Admin "Support tickets" panel is a shell over a permanently-empty array
- **Severity:** medium
- **Status:** fixed - remediated on branch remediation/audit-2026-10-11; full gate green (typecheck, lint, verify:css, verify:illustrations, verify:tokens, verify:lib-fork, test:visual 12/12 with zero baseline updates, root + admin production builds).
- **Type:** placeholder-content
- **Location:** `apps/admin/src/app/(panel)/support/page.tsx:23`, `:43`, `:46`, `:71`, `:78`, `apps/admin/src/components/admin/AdminSidebar.tsx:126`
- **What:** `const tickets: SupportTicket[] = []` is hardcoded. The `DataTable`, `StatusBadge` columns, detail sheet, "Send reply" and "Resolve/Reopen" buttons are all written and all unreachable — `selected` can never become non-null. Line 71 renders a canned reply, "Thanks for reporting. We are looking into this and will update you within 24 hours," that no code ever sends.
- **Why it matters:** A whole support workflow is presented as available in the sidebar but can never fire, and it never reads `Report` (the comment on line 46 says it "uses Report where reason = support" — it does not). If an admin assumes tickets are triaged here, real reports in `/api/reports` go unattended.
- **Fix:** Delete the page + sidebar entry, or fetch from `Report` where `reason = 'support'` behind a real `/api/support` route. Remove the unreachable JSX rather than leaving it as a decoy.

---

### [TODO-004] `/api/deals/new` — implemented, rate-limited, tested, and called by nothing
- **Severity:** medium
- **Status:** fixed - remediated on branch remediation/audit-2026-10-11; full gate green (typecheck, lint, verify:css, verify:illustrations, verify:tokens, verify:lib-fork, test:visual 12/12 with zero baseline updates, root + admin production builds).
- **Type:** dead-code
- **Location:** `src/app/api/deals/new/route.ts:1`, `src/app/api/deals/new/route.test.ts:38`, `tests/e2e/deals.spec.ts:49`
- **What:** Full POST handler with role+profile gate (migration `202610060004`), unit tests and e2e tests — but no production caller. The only client for deals is `src/features/deals/DealsClient.tsx:92`, which fetches `/api/deals` (list) and `/api/deals/{id}/tap`; it never POSTs to `/api/deals/new`. Repo-wide grep for `deals/new` returns only the route, its tests, the migration, and e2e.
- **Why it matters:** Creator-side deal self-posting is advertised by the migration title (`deal_post_role_and_profile_gate.sql`) and gated in SQL, but no shipped UI can reach it. Anyone reading the e2e suite concludes the feature is live and covered. Either wire it into the upload/deals UI or delete it with its tests.
- **Fix:** Wire `POST /api/deals/new` into the Deals page create flow, or delete route + `route.test.ts` + the e2e blocks that only exercise it.

---

### [TODO-005] `/api/billing/plan-change` — full Razorpay plan-change flow with no caller
- **Severity:** medium
- **Status:** fixed - remediated on branch remediation/audit-2026-10-11; full gate green (typecheck, lint, verify:css, verify:illustrations, verify:tokens, verify:lib-fork, test:visual 12/12 with zero baseline updates, root + admin production builds).
- **Type:** dead-code
- **Location:** `src/app/api/billing/plan-change/route.ts:22`, `src/app/api/billing/status/route.ts:91`
- **What:** A complete upgrade/downgrade endpoint (validate target plan → verify ownership → idempotent Razorpay subscription update → `pendingPlanChangeTo`/`pendingPlanChangeAt` bookkeeping → `apply_plan_event`). `BillingClient.tsx` only calls `/api/billing/checkout`, `/api/billing/verify`, `/api/billing/cancel`, `/api/creator/application`, `/api/categories`. Nothing POSTs to `/api/billing/plan-change`; `BillingClient` renders plan cards whose only action is checkout.
- **Why it matters:** The `User.pendingPlanChangeTo` columns, migration `202610100001`… and the `/api/billing/status` branch that *reports* `pendingPlanChange` (line 91) are all live machinery with no producer. A user upgrading from Silver to Gold is silently forced through a full cancel+new-checkout, not the designed proration path. Needs-validation: confirm no external caller (e.g. a future mobile client) — but nothing in this repo reaches it.
- **Fix:** Add an "Upgrade"/"Switch plan" action to the plan cards in `BillingClient.tsx` that POSTs `toPlanId`, or delete the endpoint and the `pendingPlanChange` reporting branch in `/api/billing/status`.

---

### [TODO-006] `/api/billing/status` — only reachable from an e2e test
- **Severity:** low
- **Status:** fixed - remediated on branch remediation/audit-2026-10-11; full gate green (typecheck, lint, verify:css, verify:illustrations, verify:tokens, verify:lib-fork, test:visual 12/12 with zero baseline updates, root + admin production builds).
- **Type:** dead-code
- **Location:** `src/app/api/billing/status/route.ts:1`, `tests/e2e/creator-subscription.spec.ts:88`
- **What:** The handler returns plan, status, entitlements, quota and `pendingCheckout`/`pendingPlanChange` (lines 101-121). The billing page computes all of this server-side directly (`src/app/(main)/settings/billing/page.tsx:50-74`) and passes it as props; nothing in the app fetches `/api/billing/status`. The single reference in the repo is an e2e test.
- **Why it matters:** Duplicate authority for subscription state — two code paths that must agree. `needs-validation` is satisfied: the grep is unambiguous; the only risk is an external consumer, and no docs mention one.
- **Fix:** Delete it, or keep it and add the consumer that needs it (e.g. the Razorpay redirect-landing page after checkout returns).

---

### [TODO-007] `/api/push/status` — orphaned endpoint, never fetched
- **Severity:** low
- **Status:** fixed - remediated on branch remediation/audit-2026-10-11; full gate green (typecheck, lint, verify:css, verify:illustrations, verify:tokens, verify:lib-fork, test:visual 12/12 with zero baseline updates, root + admin production builds).
- **Type:** dead-code
- **Location:** `src/app/api/push/status/route.ts:4`, `src/lib/push.ts:3`
- **What:** Returns `{ supported, permission: "unknown", clientCheckRequired: true, subscriptions }`. No source file references the string `push/status`. `src/lib/push.ts` calls `/api/push/vapid-public-key`, `/api/push/subscribe`, `/api/push/unsubscribe` only; `NotificationsSettingsClient` calls `/api/push/preferences`.
- **Why it matters:** Its own comment (lines 15-17) explains a careful contract ("never claim 'granted' on the server's behalf") for a client that was never written. Dead surface area that will drift from whatever the real status call becomes.
- **Fix:** Delete it, or wire it into `NotificationsSettingsClient` — it is the only endpoint that can report the true subscription count server-side.

---

### [TODO-008] `/api/push/test` — admin-only diagnostic endpoint with no UI
- **Severity:** low
- **Status:** fixed - remediated on branch remediation/audit-2026-10-11; full gate green (typecheck, lint, verify:css, verify:illustrations, verify:tokens, verify:lib-fork, test:visual 12/12 with zero baseline updates, root + admin production builds).
- **Type:** dead-code
- **Location:** `src/app/api/push/test/route.ts:13`, `:14`, `:76`
- **What:** Sends a real "Getnayi test notification" push to the calling admin's own account, then busy-polls `push_delivery_queue` for up to 6 seconds (`WAIT_MS = 6000`, `sleep(700)` in a loop) before answering. Nothing fetches it. The admin app has a `/api/push-health` route and a `scaling` panel instead.
- **Why it matters:** It is a 6-second blocking route on Hobby's shared function budget with a rate limit (5/min) — reachable by any authenticated admin who knows the URL, and it is the only route in the app that deliberately spends 6s of wall clock. It also writes a `Notification` row per call.
- **Fix:** Delete it, or move the queue-drain check into `/api/push-health` (which already exists) and drop the polling loop.

---

### [TODO-009] `/api/me/history` — "continue watching" endpoint with no consumer
- **Severity:** medium
- **Status:** fixed - remediated on branch remediation/audit-2026-10-11; full gate green (typecheck, lint, verify:css, verify:illustrations, verify:tokens, verify:lib-fork, test:visual 12/12 with zero baseline updates, root + admin production builds).
- **Type:** dead-code
- **Location:** `src/app/api/me/history/route.ts:15`, `src/lib/batch-events.ts:2`
- **What:** A paginated reader for `get_my_watch_history` whose own doc comment says "The heartbeat writer (record_events_batch) is the source; this is its reader — previously write-only." Nothing in `src/` calls `/api/me/history`. No continue-watching row exists on the profile or feed.
- **Why it matters:** The whole watch-progress write path (`useBatchViews`-style progress buckets, `interaction_events`) is being paid for on every video and has zero read surface. The comment frames the missing reader as known/accepted, but it is neither in AGENTS.md nor deferred anywhere — it reads as "unfinished" to the next dev.
- **Fix:** Surface it (a "Continue watching" row on `/profile` or `/feed`), or delete the route and stop writing the events.

---

### [TODO-010] Nine source files under `src/` with zero importers
- **Severity:** medium
- **Status:** fixed - remediated on branch remediation/audit-2026-10-11; full gate green (typecheck, lint, verify:css, verify:illustrations, verify:tokens, verify:lib-fork, test:visual 12/12 with zero baseline updates, root + admin production builds).
- **Type:** dead-code
- **Location:** `src/components/landing/WaitlistForm.tsx:11`, `src/features/landing/LandingForm.tsx:3`, `src/components/native/Pressable.tsx:13`, `src/components/native/Reveal.tsx:7`, `src/components/native/StateCrossfade.tsx:7`, `src/components/states/NoInternet.tsx:7`, `src/components/ui/DisclosureChip.tsx:17`, `src/components/ui/Textarea.tsx:9`, `src/hooks/useBatchViews.ts:8`
- **What:** Verified zero importers each (repo-wide grep, `node_modules`/`.next`/outputs excluded; only self-references and, for `WaitlistForm`, a CHANGELOG line). Notable:
  - `WaitlistForm` + `LandingForm` are **two independent implementations of the same waitlist form** — one on the `ui/` design system, one on raw `ln-*` classes — both POSTing `/api/waitlist` (a route that does exist). The landing page is gone (`src/app/page.tsx` IS the feed).
  - `NoInternet` is a full offline-screen component; `AppBoot` has its own overlay.
  - `useBatchViews` fires `view` + `progress` events via `enqueueEvent` and is superseded by `src/features/feednext/interactions.ts` (which calls `/api/events/batch` directly).
- **Why it matters:** Roughly 250 lines of unreferenced UI + one unreferenced analytics hook. Two parallel waitlist forms is actively misleading — a dev picking one will not know the other exists. `useBatchViews` is a live-looking analytics path that would double-count views if someone wired it up alongside `interactions.ts`.
- **Fix:** Delete all nine. If `useBatchViews` or `DisclosureChip` are genuinely wanted, wire them; do not leave both a design-system and a raw-CSS copy of the same form.

---

### [TODO-011] `src/features/landing/landing.css` — 99-line stylesheet imported by nobody
- **Severity:** low
- **Status:** fixed - remediated on branch remediation/audit-2026-10-11; full gate green (typecheck, lint, verify:css, verify:illustrations, verify:tokens, verify:lib-fork, test:visual 12/12 with zero baseline updates, root + admin production builds).
- **Type:** dead-code
- **Location:** `src/features/landing/landing.css:1` (`.ln-root`), `:45` (`.ln-form`), `:88` (media queries)
- **What:** Defines the complete `ln-*` landing-page system (`.ln-root`, `.ln-shell`, `.ln-hero`, `.ln-form`, `.ln-demo-grid`, `.ln-cta`, `.ln-footer`, plus 768/1024 media queries). Repo-wide grep for `landing.css` returns **0 hits**. Its only consumers would be `LandingForm.tsx` (itself dead, TODO-010) and `WaitlistForm.tsx` (dead, uses `ui/` classes). The only `.ln-*` references anywhere are inside this file plus `LandingForm.tsx`.
- **Why it matters:** Dead CSS is still linted by `verify:css` and `verify:tokens` on every commit and in CI, costing gate time and inviting edits to something no page renders. Also a trap: `ln-root` redeclares the whole token set locally, so a future edit there will look authoritative but never ship.
- **Fix:** Delete `src/features/landing/` entirely (both `LandingForm.tsx` and `landing.css`).

---

### [TODO-012] `WeeklyStrip` and `ABGate` — components for a landing page that no longer exists
- **Severity:** low
- **Status:** fixed - remediated on branch remediation/audit-2026-10-11; full gate green (typecheck, lint, verify:css, verify:illustrations, verify:tokens, verify:lib-fork, test:visual 12/12 with zero baseline updates, root + admin production builds).
- **Type:** dead-code
- **Location:** `src/components/WeeklyStrip.tsx:12`, `src/components/landing/ABGate.tsx:8`
- **What:** Neither is imported anywhere (`src/app/page.tsx` renders the feed; there is no landing route in the 58 `page.tsx` files). `WeeklyStrip` fetches `/api/weekly` (which does exist and calls `get_weekly_trending_videos`); `ABGate` reads `?v=` and POSTs `landing_view` to `/api/events/batch`.
- **Why it matters:** Two live-looking user-facing components plus a weekly-trending RPC + `/api/weekly` route that no page calls. The A/B variant machinery still works end-to-end (`/api/events/batch` accepts `landing_view`; `apps/admin/src/app/(panel)/landing-tests/page.tsx:52` reads the same `getnayi:ab-variant` key), so an operator sees a landing-tests console with permanently zero rows and no way to tell whether the tracking is broken or simply not mounted.
- **Fix:** Delete both components. If A/B testing is planned, say so in AGENTS.md; otherwise delete `/api/weekly` too and note the landing-tests panel reads an empty source.

---

### [TODO-013] Five unused runtime dependencies in the main `package.json`
- **Severity:** low
- **Status:** fixed - remediated on branch remediation/audit-2026-10-11; full gate green (typecheck, lint, verify:css, verify:illustrations, verify:tokens, verify:lib-fork, test:visual 12/12 with zero baseline updates, root + admin production builds).
- **Type:** dead-code
- **Location:** `package.json:33` (`bcryptjs`), `package.json:34` (`class-variance-authority`), `package.json:37` (`lenis`), `package.json:41` (`next-auth`), `package.json:48` (`zod`); plus `package.json:57` (`@types/bcryptjs`)
- **What:** Grepped the package name **and** its common import subpaths across `src/`, `tests/`, `visual/`, `scripts/` — zero imports for all five.
  - `bcryptjs` — Supabase Auth hashes passwords server-side; no local hashing exists.
  - `class-variance-authority` — used in `apps/admin/src/components/ui/Sheet.tsx:5` (admin app), but **not** anywhere in the main app.
  - `lenis` — smooth-scroll; the app uses native snap-scroll (`fn-snap`).
  - `next-auth` — the app uses `@supabase/ssr` exclusively; AGENTS.md lists no Auth.js.
  - `zod` — validation is hand-rolled in `src/lib/validate.ts`.
- **Why it matters:** `next-auth@5.0.0-beta.32` is a **beta** auth library in the dependency tree of an app that does not use it — pure CVE/blast-radius surface on every `npm audit`. The rest is dead install weight, inflated `sbom/root.cdx.json`, and a false signal to the next dev ("there must be an Auth.js layer somewhere").
- **Fix:** Remove all five plus `@types/bcryptjs`. Run `npm run sbom` afterwards so `sbom/root.cdx.json` matches.

---

### [TODO-014] `hinglish`/`HINGLISH` copy alias and other unreferenced exports
- **Severity:** low
- **Status:** fixed - remediated on branch remediation/audit-2026-10-11; full gate green (typecheck, lint, verify:css, verify:illustrations, verify:tokens, verify:lib-fork, test:visual 12/12 with zero baseline updates, root + admin production builds).
- **Type:** dead-code
- **Location:** `src/lib/copy.ts:19` (`export const HINGLISH = COPY`), `src/design-system/animations.ts:7` (`NATIVE_CALM`), `src/design-system/animations.ts:9` (`nativeTransition`), `src/utils/format.ts:8` (`formatFollowers`), `src/services/storage.ts:41` (`useStoredState`), `src/lib/external-link.ts:95` (`isInstalledPwa`), `src/lib/batch-events.ts:123` (`flushNow`), `src/lib/batch-events.ts:132` (`getQueueSize`), `src/lib/shareCopy.ts:57` (`buildWhatsAppPreview`)
- **What:** Each identifier appears **only at its own definition line** (verified by whole-tree grep incl. tests). Notes:
  - `HINGLISH = COPY` is a pure alias — three importers use `COPY` (`CategoryClient.tsx:11`, `ProductSiblings.tsx:8`, `ProductQA.tsx:6`); none use `HINGLISH`.
  - `NATIVE_CALM` and `nativeTransition` are exported from `design-system/animations.ts` but `@/design-system/animations` has **zero importers** repo-wide — only `motionVariants` survives, via `src/design-system/index.ts:5`.
  - `formatFollowers` duplicates `formatCount` (`format.ts:1`) with only cosmetic differences (`1.2K` vs `1.2k`, no `10000`–`100000` rounding band). 23 files import `formatCount`; 0 import `formatFollowers`.
- **Why it matters:** Two competing number formatters is a real footgun — a dev reaching for `formatFollowers` gets a different `12K` → `12.0k` result than the rest of the app. `HINGLISH = COPY` implies a localisation layer that does not exist. Dead motion tokens read as "the spring system is wired up".
- **Fix:** Delete all nine. If `formatFollowers` casing was intentional, say which is canonical and delete the other.

---

### [TODO-015] Dead helper exports in `entitlements.ts`, `admin/lib`, and `bunny.ts`
- **Severity:** low
- **Status:** fixed - remediated on branch remediation/audit-2026-10-11; full gate green (typecheck, lint, verify:css, verify:illustrations, verify:tokens, verify:lib-fork, test:visual 12/12 with zero baseline updates, root + admin production builds).
- **Type:** dead-code
- **Location:** `src/lib/entitlements.ts:48` (`getEntitlements`), `src/lib/entitlements.ts:56` (`canUploadVideo`), `src/lib/bunny.ts:123` (`signedPlaybackUrl`), `src/lib/bunny.ts:150` (`signedPreviewUrl`), `apps/admin/src/lib/routes.ts:49` (`checkAdminAccess`), `apps/admin/src/lib/session.ts:42` (`rateLimitGuard`), `apps/admin/src/lib/session.ts:29` (`rateLimitResponse`)
- **What:**
  - `getEntitlements` is referenced only at `entitlements.ts:53` — inside `canViewAnalytics`. All 26 real call sites use `getSubscription` + `entitlementsFor`.
  - `canUploadVideo` appears only at its own definition. The upload gate uses `gateVideoUpload` (`entitlements.ts:194`).
  - `signedPlaybackUrl` is referenced only in a **comment** at `bunny.ts:167` ("remains available for a zone with token auth enabled"). `signedPreviewUrl` appears only at its definition. Playback in fact goes through `signedStreamUrl` (15 references).
  - `checkAdminAccess` appears only at its own definition. `requireAdmin` (its sibling, line 19) **is** used by `apps/admin/src/app/(panel)/layout.tsx:6`.
- **Why it matters:** `canUploadVideo` is the single most dangerous name in the file — a dev wiring a new upload surface would use it and get a quota read with **no creator-approval gate**, silently bypassing the `creator_approval_required` AppSetting that `gateVideoUpload` enforces. `signedPreviewUrl`/`signedPlaybackUrl` imply Bunny token auth is available when AGENTS.md documents the Stream zone as referer-protected.
- **Fix:** Delete all seven. If `canUploadVideo` is wanted, rename it to `hasQuotaRemaining` and document that it is NOT an authorisation gate.

---

### [TODO-016] `src/constants/index.ts` ships a second, parallel copy of app config and nav
- **Severity:** medium
- **Status:** fixed - remediated on branch remediation/audit-2026-10-11; full gate green (typecheck, lint, verify:css, verify:illustrations, verify:tokens, verify:lib-fork, test:visual 12/12 with zero baseline updates, root + admin production builds).
- **Type:** dead-code
- **Location:** `src/constants/index.ts:1` (`APP_CONFIG`), `:10` (`NAV_ITEMS`), `:18` (`CATEGORIES`)
- **What:** A second constants module duplicating live config. `APP_CONFIG` is imported by nobody (grep: only `startup-docs/trd/TRD-002-frontend-architecture.md:114`). It hardcodes `maxCaptionLength: 280`, `supportEmail: "support@Getnayi.app"` (note the `.app` TLD, and capital G), `tagline`, `apiUrl` from `NEXT_PUBLIC_API_URL`. `NAV_ITEMS` is imported only by `apps/design-lab/src/components/Gallery.tsx:59` — a separate app that hardcodes its own copy. `CATEGORIES` (8 hardcoded slugs) is imported by `BrandApplicationClient.tsx:10` and `CookiesClient.tsx:16`, while the live category list comes from `/api/categories` (`BrandApplicationClient.tsx:177` fetches it).
- **Why it matters:** Three sources of truth for the same facts. `supportEmail` differs from the real one (`support@getnayi.com` in `src/app/api/billing/checkout` and `BillingClient` dunning copy), so the help/support address a dev reads from `APP_CONFIG` is wrong. The 8 hardcoded `CATEGORIES` will silently drift from the DB and is currently mixed into two live components.
- **Fix:** Delete `APP_CONFIG` and `NAV_ITEMS`. For `CATEGORIES`, either delete it and make `BrandApplicationClient`/`CookiesClient` use the fetched list, or document it as an offline fallback.

---

### [TODO-017] Three fabricated creator testimonials ship as the live pricing default
- **Severity:** medium
- **Status:** fixed - remediated on branch remediation/audit-2026-10-11; full gate green (typecheck, lint, verify:css, verify:illustrations, verify:tokens, verify:lib-fork, test:visual 12/12 with zero baseline updates, root + admin production builds).
- **Type:** placeholder-content
- **Location:** `src/lib/pricing-config.ts:18` (`SAMPLE_TESTIMONIALS`), `:25`, `:36`, `:47`, `:110`, `src/lib/pricing-config.ts:111` (`proofStats: []`)
- **What:** Three invented endorsements with named handles — "Ananya Rao" `@ananya.reviews`, "Karthik Menon" `@karthik.tech`, "Priya Nair" `@priya.home` — with specific outcome claims ("Went from 4 to 20 uploads a month", "Doubled product-link clicks in a month"). They are the default `testimonials` when no `pricing_config` AppSetting row exists. `mergeConfig` (line 136) force-defaults `isSample: t.isSample !== false`, so stored entries are also treated as sample unless explicitly unchecked.
- **Why it matters:** The header comment (lines 12-15) claims "The UI labels every sample entry as 'Sample' so invented quotes can never be presented as real endorsements" — **that label does not exist.** Grep for `isSample` across `src/` returns only `pricing-config.ts` and `pricing-types.ts`; `BillingClient.tsx` (the only consumer, via `config` at line 160) never renders `config.testimonials` or `config.proofStats` at all. So the safety mechanism is the absence of rendering — which means the moment someone wires testimonials into the pricing page, three fabricated named quotes with fake handles and invented metrics ship to paying users with no "Sample" tag. The admin editor (`apps/admin/src/app/(panel)/pricing/page.tsx:176, 190`) *does* surface the sample count, so an operator believes the labelling is handled.
- **Fix:** Delete `SAMPLE_TESTIMONIALS` and default `testimonials: []`. If testimonials ship later, build the "Sample" badge first and require an explicit `isSample: false` from the admin editor before any quote renders.

---

### [TODO-018] Every `catch {}` in the codebase is silent — 69 occurrences, several on money and delete paths
- **Severity:** medium
- **Status:** fixed - remediated on branch remediation/audit-2026-10-11; full gate green (typecheck, lint, verify:css, verify:illustrations, verify:tokens, verify:lib-fork, test:visual 12/12 with zero baseline updates, root + admin production builds).
- **Type:** stub
- **Location:** `src/services/storage.ts:25`, `:32`, `src/components/landing/ReferralCapture.tsx:17`, `src/components/landing/ABGate.tsx:21`, `:33`, `src/app/api/videos/[id]/like/route.ts:49`, `src/app/api/videos/[id]/save/route.ts:46`, `src/app/api/users/[id]/follow/route.ts:53`, `src/lib/redis.ts:57`, `:64`, `:108`, `src/lib/supabase/pool.ts:31`, `:46`, `src/features/feednext/components/ProductSheet.tsx:97` (and ~55 more; grouped)
- **What:** Empty catch blocks swallow every error with zero logging. Most are benign (localStorage reads, analytics beacons). Several are not: the like/save/follow handlers and `pool.ts` cookie-setting catch-and-drop on the write path.
- **Why it matters:** A `catch {}` around `cookiesToSet.forEach(... cookieStore.set(...))` (`pool.ts:31`, `:46`) means a Supabase session-refresh cookie that throws is silently dropped — the user keeps a stale session with no error anywhere. `redis.ts:57/64/108` silently degrades rate limiting. AGENTS.md documents the Upstash→memory fallback as a *logged* condition (`rate-limit-store.ts`), but `lib/redis.ts` is a separate module and logs nothing.
- **Fix:** Add `console.warn("[module] op failed:", err)` to the ~10 catches on server paths (api routes, `lib/redis.ts`, `lib/supabase/pool.ts`). Leave the client-localStorage ones empty.
- **Verified (2026-10-13, remediation batch "impl-debt-todo-remainder"):** the named server sites now log. `src/lib/redis.ts:57/:66/:112` log set/del/parse, `src/lib/supabase/pool.ts:34/:50` log the cookie-write and replica-cookie-write drops, and `src/lib/video-interaction.ts:84/:108-109` carry the API-error and authoritative-count logs (like/save/follow/share were folded into `handleVideoInteraction`, so the four route files the finding names contain no `catch` at all). Client-localStorage stays empty-with-comment by design (`src/services/storage.ts:23/:30`, `ReferralCapture.tsx:16`), and `src/components/landing/ABGate.tsx` no longer exists (deleted with the landing page), so its two sites are moot. Remaining empty catches are comment-documented and out of scope here — see the lint `no-empty` state in `npm run lint`.

---

### [TODO-019] Two e2e tests self-skip whenever the feed is empty or has one slide
- **Severity:** low
- **Status:** fixed - remediated on branch remediation/audit-2026-10-11; full gate green (typecheck, lint, verify:css, verify:illustrations, verify:tokens, verify:lib-fork, test:visual 12/12 with zero baseline updates, root + admin production builds).
- **Type:** disabled-code
- **Location:** `tests/e2e/feed.spec.ts:56`, `:82`, `tests/e2e/feed.spec.ts:151`
- **What:** `test.skip()` inside the test body when `!data.videos?.length`, when `count < 2`, and (line 151) a third data-dependent skip. These report as **skipped, not failed**, so a green CI run proves nothing about deep-link resolution or single-active-player behaviour.
- **Why it matters:** Test C and Test D are the only regression guards for feed snap-scroll and the windowed-player mount rule that AGENTS.md's SP2 notes call load-bearing ("feednext mounts a real `<video>` only for the active window (liveIndex ± 1)"). On an empty CI database they silently never execute. Contrast with `tests/e2e/consent.spec.ts:134` and `visual/auth-pages.visual.spec.ts:125`, which pass an explicit *reason string* — these three pass none.
- **Fix:** Seed at least two videos in a global setup fixture so the guards always run, or convert the skips to hard failures with a clear message so a red pipeline surfaces the missing fixture.
- **Resolved (2026-10-13, remediation batch "impl-debt-todo-remainder"):** took the seed path. `seedFeedVideos()` + `cleanupFeedFixture()` in `tests/e2e/helpers.ts` create a dedicated fixture creator and three `PUBLISHED` rows (insert shape copied from the proven `scripts/seed-dev-videos.js`, since `publish_video()` always writes `PENDING` and the status flip is service-role-only), then drop the `feed:anon:*` guest cache — an earlier spec can pin an empty feed for its full 60s TTL, which is exactly the state these guards skip on; `feed.spec.ts` wires both into `beforeAll`/`afterAll`. The skips were deliberately **not** converted to hard failures: they stay as the documented fallback for a run where seeding is impossible (no service-role env), and their reasons now say that, so a fixture problem degrades to today's skip instead of a new red. **Unverified here:** this batch cannot run `npm run test:e2e` (no dev server, and e2e is not in the gate list), so the first real e2e run is the proof — if the fixture misbehaves the failure mode is a skip, not a false pass.

---

### [TODO-020] Stale `eslint-disable` comments that no longer suppress anything
- **Severity:** low
- **Status:** fixed - remediated on branch remediation/audit-2026-10-11; full gate green (typecheck, lint, verify:css, verify:illustrations, verify:tokens, verify:lib-fork, test:visual 12/12 with zero baseline updates, root + admin production builds).
- **Type:** marker
- **Location:** `src/features/feednext/components/ProductDock.tsx:54`, `src/features/feednext/components/ProductSheet.tsx:39`, `src/features/upload/UploadNext/parts/ProductSheet.tsx:94`, `src/features/feednext/FeedNextClient/hooks/useFeedRuntime.ts:234`
- **What:** Four `// eslint-disable-next-line react-hooks/exhaustive-deps` suppressions. `ProductDock` and both `ProductSheet`s import no hooks from `react` at all (their state is props-driven), so the rule cannot fire on the following line. The `ProductSheet` ones sit directly above `useEffect` bodies that do read their deps.
- **Why it matters:** The other 34 `eslint-disable`s in the repo are `@next/next/no-img-element` (deliberate — Bunny CDN URLs bypass `next/image`) plus one `jsx-a11y/media-has-caption` and one `react-hooks/set-state-in-effect` with a written justification. These four are the only ones with no justification and, in two cases, no possible target — the classic signature of a hook that was deleted but the comment stayed. A stale suppression hides the rule if the code is ever restored.
- **Fix:** Delete the two in `components/ProductDock.tsx` / `ProductSheet.tsx`. For the two real `useEffect` sites, either satisfy the deps or keep the disable with a one-line reason (AGENTS.md permits comments when asked; a bare suppression is not a reason).

---

### [TODO-021] `/api/me/delete` is a permanent 410 tombstone kept "for one release" — still shipping
- **Severity:** low
- **Status:** fixed - remediated on branch remediation/audit-2026-10-11; full gate green (typecheck, lint, verify:css, verify:illustrations, verify:tokens, verify:lib-fork, test:visual 12/12 with zero baseline updates, root + admin production builds).
- **Type:** disabled-code
- **Location:** `src/app/api/me/delete/route.ts:6`, `:23`
- **What:** The file header says *"Legacy endpoint kept for one release"* (2026 era; the comment dates to the lifecycle migration). The handler authenticates, rate-limits, then unconditionally returns HTTP 410 with a fixed message. No client references it (grep for `me/delete` in `src/` returns only this file).
- **Why it matters:** This is intentional and correctly implemented — it exists so a stale client cannot bypass the 30-day grace window. But it is undocumented in AGENTS.md (which describes the lifecycle but never this route), and "one release" has long passed. A future reader will assume the comment is current.
- **Fix:** Either delete it (the grace window is enforced server-side in the RPC regardless) or update the comment to name the date it was retained and add one line to AGENTS.md so the next audit doesn't re-flag it.

---

### [TODO-022] Zero `TODO`/`FIXME`/`HACK`/`XXX`/`@ts-ignore` in source; the 14 "TODOs" are a false positive
- **Severity:** info
- **Status:** no action - negative result; verified clean, nothing to fix (see Fix: None).
- **Type:** marker
- **Location:** `src/features/upload/UploadNext/index.tsx:228-232`, `src/features/feednext/geometry.ts:12`, `:21`, `:39`, `:48`, `:64`, `:74`, `:79`, `:164`, `:169`
- **What:** The prior count of "TODO 14" is an artifact of case-insensitive substring matching against `…GapToDock`, `…contentGapToDock` and the upload step machine's literal `"todo"` step state. A case-sensitive `\b(TODO|FIXME|HACK|XXX)\b` sweep over `src/`, `apps/` returns **one** match, and it is in `.agents/skills/impeccable/scripts/live-browser.js:7247` — vendored skill tooling, not project source.
- **Why it matters:** Stated explicitly so this axis isn't re-run on the same bad signal. The codebase genuinely has no TODO debt markers.
- **Fix:** None. Keep using case-sensitive word-boundary matching for this sweep.

---

### [TODO-023] Categories are clean: no unused CSS classes, no orphaned routes, no disabled feature flags
- **Severity:** info
- **Status:** no action - negative result; verified clean, nothing to fix (see Fix: None).
- **Type:** dead-code
- **Location:** n/a
- **What:** Verified and clean:
  - **CSS:** all 30 stylesheets under `src/`, `apps/admin/src/`, `apps/design-lab/src/` were parsed for `.class` selectors and cross-checked against every class token in every `.ts/.tsx/.js/.mjs/.html` file plus every other stylesheet. **Zero unreferenced classes** — except that the whole of `landing.css` is unreachable (TODO-011), which is a file-level not a class-level finding. `tokens.css` is correctly imported by `src/app/globals.css:2`.
  - **API routes:** a dynamic-segment-aware sweep matched all 155 route handlers (97 main + 58 admin) against every `/api/...` string in their app. **Every route has a caller** except the five in TODO-004…009. The three `vercel.json` crons all resolve to real, authenticated handlers.
  - **Feature flags:** no hardcoded-false flag, no `ENABLE_*`/`DISABLE_*` constant, no `MAINTENANCE_MODE` pinned off in source (`src/proxy.ts` + `src/middleware.ts` read it correctly).
  - **Integrations:** Bunny, ZeptoMail, Upstash, PostHog, Clarity and Turnstile are all wired with honest failure handling — `turnstile.ts:15` distinguishes `misconfigured` from `missing`; `email.ts:44` returns `skipped:true` with an error code rather than pretending success; `analytics.ts` gates every SDK init behind consent. The silent-no-op cases that exist (`/api/vitals` logging to console, Clarity with no key) are documented in AGENTS.md or are the correct behaviour for a web-vitals sink.
- **Why it matters:** Prevents the next audit from re-sweeping these three categories.
- **Fix:** None.
