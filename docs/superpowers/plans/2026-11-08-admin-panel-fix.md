# Admin Panel Fix Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Execute the approved admin-panel audit action plan (2026-11-08): fix broken functionality, remove dead/duplicate surfaces, restructure navigation, and add the required DB migrations — without regressing the main app.

**Architecture:** Keep both apps' conventions (Next.js 16 admin app, server components by default, service-role server-side, byte-identical lib/type copies across `src/lib` and `apps/admin/src/lib`). Fixes are code-side + additive migrations. No destructive DB ops; no behavior changes to the main app except the two explicitly listed cross-app fixes (notification track writer, settings single-store direction).

**Tech Stack:** Next.js 16 (admin) / 15 (main), TypeScript, Tailwind, Supabase (hand-authored SQL migrations), Vitest (admin suite), Playwright visual tests.

**Spec:** `docs/superpowers/plans/2026-11-08-admin-panel-fix.md` implements the audit report delivered 2026-11-08 (see `AGENTS.md` + the conversation report).

## Global Constraints

- **Read-only audit is over; code edits are now permitted.** Still: never push to prod, never run destructive DB queries, never deploy.
- **Schema changes only via new hand-authored files in `supabase/migrations/`** (never edit applied migrations ` 2026-11-08, all migrations ≤ 202611080003 are considered applied). Name new files `20261108NNNN_<slug>.sql`.
- **Byte-identical copies:** any change to `apps/admin/src/types/database.types.ts` must be mirrored in `src/types/database.types.ts` (and vice versa). Same rule for shared `src/lib` modules that exist in both trees (check `npm run verify:lib-fork`).
- **Do not touch** the legacy `CmsPage`-backed SQL table; the legacy console is removed (below), but any table with historical data is kept unless a DEP drop migration is explicitly approved.
- **No new UI features beyond the audit scope.** Fixes only. No new tabs, no new pages beyond what the plan lists.
- **Verification gates before completion:** `npm run typecheck`, `npm run lint`, `npm run verify:css`, `npm run verify:illustrations`, `npm run verify:tokens`, `npm test` (root + admin suites), `npm run test:visual` (zero baseline drift unless intentional redesign). Builds/visual runs must happen in the temp copy (`C:\Users\venug\AppData\Local\Temp\opencode\buildcheck`) due to OneDrive `.next` EINVAL.
- **Commit discipline:** one commit per task group (or per logical fix), never mixed with unrelated changes. No secret values in commits.

## Review Focus

1. **MFA toggles:** a user with MFA enabled must be able to disable it from the Security page without a pre-existing code (the confirm step must collect the code).
2. **Campaign idempotency:** re-running the campaign cron must never re-insert notifications for an already-processed campaign (throttled or not).
3. **Null/absent payloads:** settings/legal/maintenance payloads with missing optional fields must not reset stored values (legal flags, maintenance windows, effectiveAt).
4. **Filter casing:** provider/status filters must be case-insensitive against stored values.
5. **Deletion safety:** removing legacy routes/pages must not break imports in remaining pages (grep before delete).
6. **Plan-grant safety:** ELITE must never be grantable via the generic Users plan sheet (only via Elite application flow).

---

## Task Groups

Each task group is independently implementable and testable. Workers (subagents) claim one group exclusively and must not edit files outside it.

### T-C0 (Central — coordinator): Sidebar restructure

**Files:**
- Modify: `apps/admin/src/components/admin/AdminSidebar.tsx`

**Changes:**
- Reorganize `navGroups` to the 6-group structure from the audit §7:
  1. **Overview**: Dashboard, Analytics
  2. **Content & Discovery**: Videos, Deals, Deal Slots, Categories, Moderation, Reports, Comments, Uploads, Catalog
  3. **People & Businesses**: Users, Creators, Brands, Promotions, Brand Pilots, Applications
  4. **Growth & Insights**: Referrals, Waitlist (label → "Waitlist · Archive"), Search Misses, Intent, Brand Dashboard
  5. **Messaging**: Broadcasts (href `/notifications`), Campaigns, Overview (`/notifications/overview`), Native Devices, Delivery Queue
  6. **System & Security**: Settings, Pricing, Storage, Legal, Legal Pending, Audit Logs, Security, Rate Limits, System Health, Scaling Alerts, Push Health, Maintenance
  - Remove entries for deleted pages: CMS Pages (`/cms`), Feature Flags, API Keys, Backup, Support Tickets, Embed unique (see T-C1).
  - Add **CMS** entry → `/content` (Content & Discovery group).
- Keep mobile drawer behavior unchanged (same `NavContent`).

**Status:** DONE (2026-11-08) — sidebar rewritten to the 6-group structure; dead entries removed; CMS → `/content`.

**Acceptance:** sidebar renders exactly the new item list; every href still resolves to an existing route after T-C1 deletions.

---

### T-C1 (Worker C1): Remove dead surfaces

**Files (delete):**
- Pages: `apps/admin/src/app/(panel)/cms/page.tsx`, `apps/admin/src/app/(panel)/feature-flags/page.tsx`, `apps/admin/src/app/(panel)/api-keys/page.tsx`, `apps/admin/src/app/(panel)/backup/page.tsx`, `apps/admin/src/app/(panel)/support/page.tsx`
- API routes: `apps/admin/src/app/api/cms/route.ts`, `apps/admin/src/app/api/cms/[id]/route.ts`, `apps/admin/src/app/api/feature-flags/route.ts`
- Keep (new CMS backend, used by `/content`): `/api/cms/pages*`, `/api/cms/media*`, `/api/cms/settings` (orphan — see T-DB note).

**Steps:**
- [ ] Grep whole repo for imports/links to the deleted pages/routes (`/cms`, `feature-flags`, `api-keys`, `backup`, `support`); confirm only sidebar references exist.
- [ ] Grep `apps/admin/src/lib/rate-limit-registry.ts` for deleted paths; remove reg entries for `/api/cms*`, `/api/feature-flags` (keep `/api/cms/pages` etc.).
- [ ] Delete the listed files.
- [ ] Run `npm run typecheck` + `npm run lint` (admin) — must pass.

**Status:** DONE (2026-11-08) — deleted `cms`, `feature-flags`, `api-keys`, `backup`, `support` pages + `/api/cms`, `/api/cms/[id]`, `/api/feature-flags` routes; registry cleaned (the `cms`, `cms-id`, `feature-flags` keys + specs removed; `/api/cms/pages*`, `/api/cms/media*`, `/api/cms/settings` kept). Grep confirms no dangling references.

**Acceptance:** no dangling imports; `/cms` 404s; `/content` reachable via sidebar.

---

### T-C2 (Worker C2): Content fixes

**Files:**
- Modify: `apps/admin/src/app/(panel)/videos/page.tsx`, `apps/admin/src/app/(panel)/deals/page.tsx`, `apps/admin/src/app/(panel)/reports/page.tsx`, `apps/admin/src/app/(panel)/moderation/page.tsx`
- Modify: `apps/admin/src/app/api/videos/route.ts`, `apps/admin/src/app/api/deals/route.ts`, `apps/admin/src/app/api/reports/route.ts`
- Modify: `apps/admin/src/app/(panel)/deal-categories/page.tsx`
- Create: `apps/admin/src/app/api/deal-categories/[id]/slots/[slotId]/release/route.ts`

**Changes:**

1. **Videos pagination** — page: add `page` state, "Prev/Next" + page indicator; pass `page`/`limit=50` to `GET /api/videos`; route already supports `page` (verify; add if missing, using `range` like `/api/reports`).
2. **Deals pagination** — same for `/deals` (limit 100 default; expose page control).
3. **Reports sort** — wire the existing sort UI:
   - route `GET /api/reports`: accept `sort` (`date|reason|status`) + `dir` (`asc|desc`); default `date desc`; apply via `.order()` with whitelisted columns.
   - page: send sort params; keep current behavior when params absent.
   - Add/extend route test `reports/route.test.ts` if one exists, else add a small vitest for the sort param mapping.
4. **Moderation reports tab deep-link** — row action "Open" / click navigates to `/reports/[id]` instead of inline Resolve/Dismiss; keep the quick actions for Videos tab. (Optionally keep resolve/dismiss but add deep-link as primary row action.)
5. **Deal Slots Release** — wire the dead button:
   - Create `POST /api/deal-categories/[id]/slots/[slotId]/release` calling RPC `release_deal_post` (verify RPC exists in migrations; use `createAdminClient().rpc('release_deal_post', { ... })` with the same args the main app uses in `src/lib/entitlements.ts:192` — read that call and mirror it).
   - Page: attach `onClick` → confirm sheet → POST → refetch allocations.
   - If the RPC signature is not fully determinable from the repo, leave the endpoint implemented against the typed name and mark UNVERIFIED in commit message; do NOT invent args.

**Acceptance:** videos/deals page past 50/100 rows; sort changes order server-side; moderation report rows open detail; Release button performs a real RPC call and refreshes.

---

### T-C3 (Worker C3): People fixes

**Files:**
- Modify: `apps/admin/src/app/api/users/route.ts`, `apps/admin/src/app/(panel)/users/page.tsx`

**Changes:**

1. **Role-preserving reinstate** — in `PATCH /api/users`, reinstate (`SUSPENDED` → active) must restore the pre-suspension role instead of hard-coding `USER`:
   - The route already reads the `before` row (`users/route.ts:161`). Store the pre-suspension role at suspension time? No schema change: when a row with role `SUSPENDED` is PATCHed with `role: "USER"` (reinstate), set `role` to the `before` row's stored original role if available, else keep a `USER` default. Add a column is **not** necessary if we use the existing pattern: the suspend action already writes the original role before flipping. Inspect current suspend code; if it destroys the original role, change suspend to keep it in a new column `previous_role` (migration `202611080101_users_previous_role.sql` — ADD COLUMN IF NOT EXISTS, nullable) and reinstate reads it.
   - Guard: if `previous_role` is null (legacy rows), reinstate to `USER` (current behavior) — safe fallback.
2. **Exclude ELITE from plan grant** — in the Users page plan sheet, filter `PLAN_ORDER` to exclude `ELITE`; also guard `apply_plan_event` MANUAL_GRANT path in the route to reject `ELITE` with 400 unless the caller is the applications pipeline (i.e., keep ELITE only via `decide_elite_request`). Do not change `apply_plan_event` itself (DB).

**Acceptance:** suspending a BRAND and reinstating from Users restores BRAND; ELITE is not offered in the plan sheet and `POST /api/users` with plan `ELITE` returns 400.

---

### T-C4 (Worker C4): Growth & analytics fixes

**Files:**
- Modify: `apps/admin/src/app/(panel)/analytics/page.tsx`, `apps/admin/src/app/api/analytics/route.ts`
- Modify: `apps/admin/src/app/(panel)/referrals/page.tsx`
- Modify: `apps/admin/src/app/(panel)/catalog/page.tsx`
- Modify: `apps/admin/src/app/(panel)/intent/page.tsx`
- Modify: `apps/admin/src/app/(panel)/waitlist/page.tsx`

**Changes:**

1. **Analytics labels** — chart + stat card must use `dailySignups` (route already returns it; page only declared `dailyActiveUsers`):
   - page: extend `Analytics` type with `dailySignups: number[]`; chart "New users per day" renders `dailySignups`; "New signups (14d)" = sum of `dailySignups`; keep DAU where it belongs (e.g., a "Daily active" stat if present).
   - route: fix "Top videos" `creator` mapping to actually fetch the creator `User` name, not the category (`analytics/route.ts:79-83`). Embed `creator: { name }` from the videos' `user_id` join; keep `category` separately.
2. **Referrals** — remove the nonexistent `activated` stage from the funnel and stat cards (no producer). Keep "Signups" and, if shown, label visits as "captured visits". Do not add producers.
3. **Catalog** — relabel the console as a read-only catalog/research surface (title/subtitle), remove "dedupe tool" framing and any implied merge actions (there are none). Keep pagination/search.
4. **Intent** — fix stale subtitle ("Aggregated from last 5k interaction_events" → "All-time aggregation").
5. **Waitlist** — title/subtitle label "Waitlist · Archive (historical data)".

**Acceptance:** analytics chart shows signups; top-videos list shows real creator names; referrals funnel has no dead stage; catalog copy matches read-only reality.

---

### T-C5 (Worker C5): Messaging fixes

**Files:**
- Modify: `apps/admin/src/app/(panel)/notifications/overview/page.tsx`, `apps/admin/src/app/api/notifications/overview/route.ts`
- Modify: `apps/admin/src/app/(panel)/notifications/queue/page.tsx`, `apps/admin/src/app/api/notifications/queue/route.ts`
- Modify: `apps/admin/src/app/(panel)/notifications/page.tsx`, `apps/admin/src/app/(panel)/campaigns/page.tsx`
- Modify: `src/app/api/notifications/track/route.ts` (MAIN app — the one allowed cross-app change)
- Create: `supabase/migrations/202611081001_fix_campaign_processor.sql` (see T-DB)

**Changes:**

1. **Overview provider health** — page currently reads flat keys `fcmConfigured/fcmEnabled/webPushConfigured`; RPC returns nested `{ webPush: {...}, nativeFcm: {...} }`. Normalize in the route: map nested → flat booleans (`fcmConfigured`, `fcmEnabled`, `webPushConfigured`) before returning, so the page works without changes (or update the page to the nested shape — pick one, keep it in the route for testability). Add/extend `route.test.ts` if present.
2. **Queue provider filter** — route: lowercase the param and compare against stored lowercase (`web-push`/`fcm`); page choices stay uppercase labels.
3. **Campaign "Test only" audience** — add a test-recipient input (single user id or email) to the campaign create sheet when "Test only" is selected; send `userIds` accordingly. If email-based resolution isn't available, restrict to user-id input.
4. **Campaign Opened/Clicked writer** — in main-app `POST /api/notifications/track` (which records `notification_events`), also update `notification_deliveries` rows for the same notification: set `opened_at` on `opened`, `clicked_at` on `clicked` (verify column names in migration `202610310003:41-42`). Guard: only when delivery row exists.
5. **Cross-link hint** — notifications page: add a one-line hint under the compose box ("For scheduled/approved broadcasts, use Campaigns") linking to `/campaigns`.
6. **Throttled campaign processor fix** — see T-DB (migration). The page/UI needs no change; the migration must make `process_notification_campaigns` idempotent per campaign (carry the count of already-inserted notifications instead of resetting `v_i`, or insert with `on conflict do nothing` guarded by a deterministic uniqueness key). Verify the current function body in `202611020002:252-291` and write a corrected `CREATE OR REPLACE FUNCTION` in the new migration.

**Acceptance:** provider health shows real state; queue filter matches; test-only campaigns contain the chosen recipient; opened/clicked stats become non-zero after a real open/click; re-running the campaign cron does not duplicate notifications.

---

### T-C6 (Worker C6): System / security / legal / ops fixes

**Files:**
- Modify: `apps/admin/src/app/(panel)/security/page.tsx`, `apps/admin/src/lib/supabase/actions.ts`
- Modify: `apps/admin/src/app/(panel)/legal/[id]/page.tsx`, `apps/admin/src/app/api/legal/versions/[id]/route.ts`, `apps/admin/src/app/(panel)/legal/page.tsx`
- Modify: `apps/admin/src/app/(panel)/maintenance/page.tsx`
- Modify: `apps/admin/src/app/(panel)/storage/StorageClient.tsx`, `apps/admin/src/app/api/storage/route.ts`
- Modify: `apps/admin/src/app/(panel)/health/HealthClient.tsx`
- Modify: `apps/admin/src/app/(panel)/audit-logs/page.tsx`, `apps/admin/src/app/api/audit-logs/route.ts`
- Modify: `apps/admin/src/app/(panel)/settings/page.tsx`

**Changes:**

1. **MFA disable + recovery codes** — add a TOTP code input to both confirm sheets (`security/page.tsx:462-505`) and pass it to `disableMfa(code)` / `generateMfaRecoveryCodes(code)`. The server actions already require the code (`actions.ts:438-441,475-478`); UI must supply it. Show the error inline if invalid.
2. **Legal draft flags + effectiveAt** —
   - Give the unnamed `<Toggle>`s in the Edit-draft and Create-version sheets explicit `name` props (`requiresReacceptance`, `requiresNotification`) so they serialize (`legal/[id]/page.tsx:344-350,447-455`).
   - Publish sheet: include `effectiveAt` from the `datetime-local` input in the submit payload (`page.tsx:371-376,385-387`); route should pass it to the RPC (`p_effective_at`) — verify param name.
3. **Maintenance windows** — make the schedule sheet's datetime inputs controlled (`maintenance/page.tsx:93-107`), build the `windows` payload on "Schedule window", and give the per-window "Cancel" button an `onClick` that sends the updated windows array (or a DELETE) to `POST /api/maintenance`.
4. **Storage Bunny card** — replace the stub string with a truthful "configured / not configured" state from env (route already knows `BUNNY_STREAM_CDN_HOSTNAME`); remove the fake "pull zone active" copy.
5. **Health Bunny probe** — treat non-2xx as down (currently counts 403 as operational) (`HealthClient.tsx`/route).
6. **Audit logs pagination** — add page control to `/audit-logs` (route already capped at 500; add `page`/`limit` + range + count, mirroring `/api/reports`).
7. **Settings retirement** — remove the six write-only fields (app name, support email, default language, autoplay, show views, signups open) from `/settings`; replace with an informational panel: "Global site text is managed in CMS → Site settings" (link to `/content`). Leave `/api/settings` route intact (no longer called by the page) or remove it — choose removal of the page fields only; keep the route file (harmless) unless lint complains.

**Acceptance:** MFA can be disabled; recovery codes regenerate; legal flags persist; publish can be scheduled; maintenance windows add/cancel; storage/health copy truthful; audit logs page.

---

### T-DB (Central — coordinator): Migrations

**Create:**
- `supabase/migrations/202611080101_users_previous_role.sql` — `ALTER TABLE "User" ADD COLUMN IF NOT EXISTS previous_role text;` (used by T-C3). No data backfill.
- `supabase/migrations/202611081001_fix_campaign_processor.sql` — corrected `CREATE OR REPLACE FUNCTION process_notification_campaigns(...)` from `202611020002` with idempotent resume (T-C5.6). Preserve the  signature; do not edit the applied migration.
- `supabase/migrations/202611081002_extend_security_event_types.sql` — extend `security_events_type_check` to include `payment_disputed` and `subscription_cancelled` (`ALTER TABLE ... DROP CONSTRAINT ... ADD CONSTRAINT ...` including all existing 18 types + 2 new). Copy the existing constraint definition from `202609300003:42-61` and append.

**Notes (no migration):**
- `cms_global_settings` + `/api/cms/settings` are left in place (fresh WIP data, zero consumers) — parked, not removed. Documented here so no one mistakes it for live config.
- `get_connection_stats` / `security_event_log` / `AppSetting` have no CREATE in migrations. Do NOT fabricate definitions. Flag in final report; optionally export definitions from the live DB (via Supabase MCP SQL query, read-only) and add `CREATE OR REPLACE` migration if definitions are obtained.

**Status:** DONE (2026-11-08) — `202611081000_users_previous_role.sql`, `202611081001_fix_campaign_processor.sql` (idempotent resume + duplicate cleanup), `202611081002_extend_security_event_types.sql` created. `cms_global_settings` left parked (no migration).

**Acceptance:** each migration file is self-contained, additive, and idempotent (`IF NOT EXISTS` / `OR REPLACE`); no applied migration is edited.

---

### T-V (Central — coordinator): Verification

- [ ] `npm run typecheck` (root + `apps/admin`)
- [ ] `npm run lint` (root + `apps/admin`)
- [ ] `npm run verify:css`, `npm run verify:illustrations`, `npm run verify:tokens`, `npm run verify:lib-fork` (byte-identical checks)
- [ ] `npm test` (root + admin suites; new route tests included)
- [ ] `npm run test:visual` in temp copy — expects ZERO baseline updates (UI text/copy changes are render-affecting; if a baseline legitimately changes because of labeled text, run `test:visual:update`, inspect every PNG, and commit baselines in the same commit as the code that changed them).
- [ ] `npm run build` in temp copy.

---

## Execution order

1. T-DB migrations (authored first so workers can reference them).
2. T-C0 (sidebar) + T-C1 (deletions) — central, before workers touch nav-dependent pages.
3. T-C2…T-C6 in parallel (disjoint file sets).
4. T-V verification; fix fallout; commit per group.
