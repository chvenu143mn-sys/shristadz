# Security audit — Getnayi (SHRISTY), source-only review

Scope: `src/` (main app, Next 15), `apps/admin/src` (admin panel, Next 16, service-role),
`supabase/migrations/`, `next.config.js`, `apps/admin/next.config.js`.
Excluded: `node_modules`, `.next`, `dist`, `build`, `graphify-out`, `.agents`, `visual/`.
Method: every finding below was traced from the route handler / server action → auth check →
query → response, cross-checked against the SQL that the handler depends on.

---

### [SEC-001] Second factor is never enforced on the `/api/*` surface; the only API gate is a 10-minute cookie
- **Severity:** high
- **Status:** fixed - remediated on branch remediation/audit-2026-10-11; full gate green (typecheck, lint, verify:css, verify:illustrations, verify:tokens, verify:lib-fork, test:visual 12/12 with zero baseline updates, root + admin production builds).
- **Location:** `src/middleware.ts:415-439`, `src/lib/mfa-ticket.ts:21-22`, `src/lib/session.ts:29-96`, `src/lib/supabase/actions.ts:148-167`, `src/lib/flow/server.ts:281-297`
- **Principal:** attacker holding only the victim's password (first factor), or anyone who steals an established `sb-*` session cookie.
- **Boundary + result:** the entire authenticated REST API becomes reachable without the second factor. Concretely they get `POST /api/auth/change-password` (add their own password, then `signOut({scope:"global"})` kills the victim's sessions — permanent account takeover), `POST /api/auth/change-email`, `DELETE /api/auth/linked-accounts` (unlink the victim's Google identity), `GET /api/me/export` (full GDPR data dump), `POST /api/me/avatar`, `GET /api/saved`, `GET /api/notifications`.
- **Why:** `continueMainSignIn` (`actions.ts:162-167`) mints a *pending* ticket but never revokes the Supabase session it just created. The middleware refuses `/api/*` **only while a valid `gn_mfa_pending` cookie exists** (`middleware.ts:421-438`); `MFA_PENDING_TTL_SECONDS = 10 * 60` (`mfa-ticket.ts:21`). After 10 minutes `verifyTicket` returns `null`, `pendingUserId` stays `null`, and the gate disappears — while the session cookie is still fully valid. The *verified* ticket (`gn_mfa_verified`, 30-day) is only ever read by `readVerifiedMfaSession` from `src/lib/flow/server.ts:282`, i.e. the page-navigation guard. No API route handler checks it: `requireAuth()` (`session.ts:92-96`) only calls `auth.getUser()` + `get_my_auth_profile()`. A session obtained by any route that never mints a pending ticket (e.g. a stolen cookie) is never gated at all.
- **Fix:** in `src/lib/session.ts`, make `requireAuth()`/`getCurrentUser()` also read `readVerifiedMfaSession(user.id)` and consult `get_my_mfa_state()` — throw a distinct `MFA_REQUIRED` when a factor is active and the verified ticket is missing — then return that as 403 from every API handler (they already funnel through `requireAuth`). Alternatively extend the middleware gate from "pending present" to "verified absent" for `/api/*`.

---

### [SEC-002] `POST /api/auth/mfa` returns the live TOTP secret for an account whose MFA is already enabled
- **Severity:** high
- **Status:** fixed - remediated on branch remediation/audit-2026-10-11; full gate green (typecheck, lint, verify:css, verify:illustrations, verify:tokens, verify:lib-fork, test:visual 12/12 with zero baseline updates, root + admin production builds).
- **Location:** `src/app/api/auth/mfa/route.ts:61-67`
- **Principal:** any authenticated session holder for the target account — a hijacked session, a shared device, or anything that can read one HTTP response (browser extension, proxy, XSS).
- **Boundary + result:** the account's `totpSecret` is disclosed verbatim inside `otpauthUrl`. Possession of the secret makes the attacker a permanent second factor: they can mint valid codes forever, including after the victim rotates the authenticator, so MFA stops protecting the account at all.
- **Why:** the branch is entered whenever `profile.totpEnabled && profile.totpSecret` — i.e. on an account that has *already completed* setup — and returns `otpauthUri(profile.totpSecret, ...)` with no password re-authentication. The codebase already has the correct pattern: the admin equivalent `beginMfaSetup` (`apps/admin/src/lib/supabase/actions.ts:366-367`) returns `{ enabled: true }` and withholds the secret once enabled, and `/api/me/verify-password` exists specifically for "re-authentication for destructive actions".
- **Fix:** in the `totpEnabled && totpSecret` branch return `{ enabled: true, emailOtpEnabled }` and drop `otpauthUrl`; only mint a secret when `totpEnabled` is false, and gate the reset path behind `POST /api/me/verify-password`.

---

### [SEC-003] No rate limit on the TOTP check in `PATCH /api/auth/mfa` `action:"disable"` → offline-rate MFA brute force
- **Severity:** medium
- **Status:** fixed - remediated on branch remediation/audit-2026-10-11; full gate green (typecheck, lint, verify:css, verify:illustrations, verify:tokens, verify:lib-fork, test:visual 12/12 with zero baseline updates, root + admin production builds).
- **Location:** `src/app/api/auth/mfa/route.ts:130-160` (compare `:94`, `:165`, `:228` which do limit `verify`, `recovery-codes`, `email-enable`), `src/middleware.ts:428`
- **Principal:** a session holder who does **not** have the second factor (i.e. exactly the attacker MFA is meant to stop).
- **Boundary + result:** the 6-digit TOTP can be brute-forced to turn MFA off for the account. `verifyTotp` (`src/lib/totp.ts:52-60`) accepts a ±1 step window, so 3 of 10^6 values are live at any instant → ~333k guesses. The only brake is the middleware's 300 req/min per-IP ceiling (`src/middleware.ts:25`); from a handful of source IPs this is hours, not days.
- **Why:** every other TOTP-consuming branch in the same handler consumes the `mfa-verify:user:${user.id}` bucket (10 per 10 min) before calling `verifyTotp`; the `disable` branch calls `rateLimit` nowhere. The route is also explicitly exempt from the pending-MFA middleware gate (`middleware.ts:428` `pathname.startsWith("/api/auth/mfa")`), so it is reachable during the half-authenticated window.
- **Fix:** consume `MFA_VERIFY` (`{limit:10, windowMs:600_000}`) keyed on `mfa-verify:user:${user.id}` at the top of the `disable` branch, exactly as the `verify` branch does.

---

### [SEC-004] `PATCH /api/auth/mfa` `action:"disable"` skips TOTP verification entirely when `totpSecret` is null
- **Severity:** (none — needs validation)
- **Status:** fixed - remediated on branch remediation/audit-2026-10-11; full gate green (typecheck, lint, verify:css, verify:illustrations, verify:tokens, verify:lib-fork, test:visual 12/12 with zero baseline updates, root + admin production builds).
- **Location:** `src/app/api/auth/mfa/route.ts:140-155`
- **Principal:** any authenticated session holder for the account.
- **Boundary + result:** if a row can reach `totpEnabled = true` with `totpSecret = NULL`, MFA is disabled with **no** proof of the second factor. Combined with SEC-003 that is an unconditional MFA bypass.
- **Why:** the guard is conditional — `if (profile.totpSecret) { …verifyTotp… }` — and falls through to the update when the secret is absent. I could not establish from source whether that row state is reachable (every writer I read, `actions.ts:439-442`, `mfa-actions.ts` no-write paths, and the admin purge at `apps/admin/src/app/api/users/[id]/purge/route.ts:100-104`, sets `totpSecret: null` *together with* `totpEnabled: false`).
- **Missing fact:** a live `SELECT count(*) FROM "User" WHERE "totpEnabled" AND "totpSecret" IS NULL` — if 0, this is dead code and should be a fail-closed `400` rather than an open question.
- **Fix:** make it fail closed — `if (!profile.totpSecret) return 400 "MFA is not enabled"`.

---

### [SEC-005] `/api/markdown` serves viewer-scoped content under a public shared-cache directive with no `Vary: Cookie`
- **Severity:** medium
- **Status:** fixed - remediated on branch remediation/audit-2026-10-11; full gate green (typecheck, lint, verify:css, verify:illustrations, verify:tokens, verify:lib-fork, test:visual 12/12 with zero baseline updates, root + admin production builds).
- **Location:** `src/app/api/markdown/route.ts:12-21`, `:80-111`, `:120-149`
- **Principal:** any anonymous visitor (or any CDN node) after an authenticated follower has fetched the same URL.
- **Boundary + result:** the markdown body of a `followers` / `only_me` video, or of a private account's profile, is stored in the shared cache and served to unauthenticated users. The mirror case (a cached 404 poisoning the CDN against a legitimate follower) also holds.
- **Why:** `mdResponse` sets `Cache-Control: public, s-maxage=300, stale-while-revalidate=3600` and `Vary: User-Agent` for *every* path, but `videoMarkdown` calls `get_video_detail`, whose result is viewer-dependent by design (`auth.uid()` visibility — see the same assumption spelled out at `src/app/api/videos/[id]/route.ts:40-46`, which carefully branches to `noStoreHeaders()` for logged-in viewers), and `profileMarkdown` calls `get_user_profile_by_username` + `get_feed_videos`. Every comparable route in the codebase does the split (`/api/videos/[id]`, `/api/search`, `/api/hashtags/[tag]/detail`, `/api/users/[id]/followers`, `/api/products/[id]/dupes` all key on `viewerKey` or set `Vary: Cookie`). `/api/markdown` is the one that does not. It is also directly reachable — `GET /api/markdown?path=/video/<id>` — not only via the middleware rewrite (`src/middleware.ts:478`).
- **Fix:** branch on `supabase.auth.getUser()` like `src/app/api/videos/[id]/route.ts:43-73` — `ANON_CACHE` for anonymous viewers, `noStoreHeaders()` otherwise (or add `Vary: Cookie`).

---

### [SEC-006] `record_deal_event` is `SECURITY DEFINER`, granted to `anon`, and unthrottled in the database
- **Severity:** medium
- **Status:** fixed - remediated on branch remediation/audit-2026-10-11; full gate green (typecheck, lint, verify:css, verify:illustrations, verify:tokens, verify:lib-fork, test:visual 12/12 with zero baseline updates, root + admin production builds).
- **Location:** `supabase/migrations/202610020001_deals.sql:132-170`; rate limits that are bypassed: `src/app/api/deals/[id]/tap/route.ts:8-12`, `src/app/api/deals/[id]/route.ts:35-39`, `src/lib/rate-limit.ts:105-106`
- **Principal:** unauthenticated holder of the public anon key (`NEXT_PUBLIC_SUPABASE_ANON_KEY`, shipped to every browser).
- **Boundary + result:** `POST /rest/v1/rpc/record_deal_event {"p_deal_id":…,"p_kind":"tap"}` in a loop inflates `Deal.viewCount` / `Deal.tapCount` without limit and inserts one `interaction_events` row per call — unbounded commerce-metric forgery plus unbounded table growth, entirely outside `DEAL_TAP` (20/min) and `DEALS` (30/min).
- **Why:** `grant execute on function public.record_deal_event(text, text) to anon, authenticated` (`202610020001_deals.sql:170`) and the body has no counter/throttle of its own — only the route applies limits, and the route is not the enforcement point when PostgREST is directly reachable. This is precisely the defect the team already fixed for views: `increment_views_batch` was revoked from anon for "exposing this function to anon/authenticated let anyone bypass all of that" (`supabase/migrations/202609160001_tier0_security_fixes.sql:106-116`); `record_deal_event` was missed.
- **Fix:** `REVOKE EXECUTE … FROM anon, authenticated; GRANT EXECUTE … TO service_role;` and call it from `src/app/api/deals/[id]/tap/route.ts` with `createAdminClient()` (the pattern already used for `increment_views_batch` at `src/app/api/events/batch/route.ts:151-154`).

---

### [SEC-007] Five `SECURITY DEFINER` write RPCs stay executable by `anon`, so every app-layer rate limit around them is optional
- **Severity:** medium
- **Status:** fixed - remediated on branch remediation/audit-2026-10-11; full gate green (typecheck, lint, verify:css, verify:illustrations, verify:tokens, verify:lib-fork, test:visual 12/12 with zero baseline updates, root + admin production builds).
- **Location:** `supabase/migrations/202608230001_intent_graph_measurement.sql:167-187` (`join_waitlist`), `:190-217` (`record_search_miss`), `:220-245` (`record_landing_test`), `:202608230005_referral_program.sql:120` (`record_referral_visit`); limits bypassed: `src/app/api/waitlist/route.ts:10-11`, `src/app/api/search/route.ts:16-22,94-98`
- **Principal:** unauthenticated holder of the public anon key.
- **Boundary + result:** unbounded inserts into `waitlist`, `search_misses`, `landing_tests` and `referral_events`. Concretely: `join_waitlist` has no route-level protection when called directly, so arbitrary third-party addresses can be injected into the marketing waitlist (only the `unique(email)` constraint limits repeats); `record_search_miss` accepts an arbitrary `p_query`/`p_result_count` pair and pollutes the concierge queue the team reads in `apps/admin/src/app/api/search-misses/route.ts`.
- **Why:** each function is `SECURITY DEFINER` and the migrations explicitly `grant execute … to anon, authenticated`, with the comment `rate-limited at the API layer` — but the API layer is not a boundary a PostgREST client can be forced through.
- **Fix:** for the analytics sinks, restrict to `service_role` (or add a per-`auth.uid()`/IP counter inside the function). For `join_waitlist`, keep anon execute but add an in-function guard (per-email cooldown + captcha token) or move it behind a proxy that the anon key cannot reach directly.

---

### [SEC-008] Any authenticated user can grant themselves the Verified badge via direct PostgREST
- **Severity:** medium
- **Status:** fixed - remediated on branch remediation/audit-2026-10-11; full gate green (typecheck, lint, verify:css, verify:illustrations, verify:tokens, verify:lib-fork, test:visual 12/12 with zero baseline updates, root + admin production builds).
- **Location:** `supabase/migrations/202609260001_restore_user_client_grants.sql:36`, `supabase/migrations/202608090001_moderation_hardening.sql:61-82`, `supabase/migrations/202608150001_legal_schema.sql:16-33`, `supabase/migrations/202609160002_tier1_subscription_foundation.sql:58-88`, `supabase/migrations/20260831040000_account_lifecycle_consolidated.sql:38-71`
- **Principal:** any logged-in user holding the public anon key.
- **Boundary + result:** `PATCH /rest/v1/User?id=eq.<own id>` body `{"isVerified": true}` sets the platform trust badge on their own profile, which is then rendered everywhere the app surfaces verification (`get_user_profile`, feed, comments, `search_all`, profile markdown — e.g. `supabase/migrations/202608200004_settings_privacy_video.sql:652`).
- **Why:** the client allowlist in `src/app/api/me/route.ts:72-94` only covers `name/bio/image/username`, but that is not the enforcement point — the browser has the anon key and talks to PostgREST directly. `GRANT SELECT, UPDATE ON public."User" TO anon, authenticated` gives table-level UPDATE, and `anon` is granted too (it is only blocked from reading rows by the out-of-repo `users_select_own`/`users_update_own` RLS policies). Every sensitive column *is* covered by a trigger — `protect_user_roles` (role, isAdmin), `protect_admin_role` (admin_role), `protect_user_plan` (plan family), `protect_user_lifecycle` (accountStatus/purgeAt/restoreSnapshot/deletedAt) — but `isVerified` is in none of them.
- **Fix:** add `isVerified` to `public.protect_user_roles()` (or a new `protect_user_trust_flags()` trigger) alongside the existing `role` / `isAdmin` checks in `202608090001_moderation_hardening.sql:66-72`.

---

### [SEC-009] The account owner can rewrite `User.email` out of band with the Supabase Auth identity
- **Severity:** medium
- **Status:** fixed - remediated on branch remediation/audit-2026-10-11; full gate green (typecheck, lint, verify:css, verify:illustrations, verify:tokens, verify:lib-fork, test:visual 12/12 with zero baseline updates, root + admin production builds).
- **Location:** `supabase/migrations/202609260001_restore_user_client_grants.sql:36`, `supabase/migrations/202608090001_moderation_hardening.sql:61-82`
- **Principal:** any logged-in user holding the public anon key.
- **Boundary + result:** `User.email` — the column the app treats as the account's address — can be set to any value by the row owner with no email-confirmation step, because Supabase Auth (`auth.users`) is never involved. It is the lookup key for the admin login-OTP fallback (`apps/admin/src/lib/supabase/actions.ts:151-191`, queried with the service role by `email`) and the address subscription/reminder mail is sent to (`src/app/api/cron/subscription-reminders/route.ts:39,60-65`, `src/app/api/me/export/route.ts:23`).
- **Why:** same missing guard as SEC-008 — `email` is not in any of the four `User` protection triggers, and table-level UPDATE is granted.
- **Missing fact for full impact:** whether anything downstream treats `User.email` as authoritative for authentication or authorisation rather than for notification. The admin OTP path *does* key on it, but `signInAsAdmin` still authenticates via `supabase.auth.signInWithPassword` first (`apps/admin/src/lib/supabase/actions.ts:85`), so this does not by itself grant admin.
- **Fix:** add `email` (and `passwordHash` if it ever gets written) to the `protect_user_*` trigger, or route email changes exclusively through `supabase.auth.updateUser` as `src/app/api/auth/change-email/route.ts:71-76` already does.

---

### [SEC-010] Admin IP derivation trusts the client-supplied leftmost `X-Forwarded-For`, defeating the gate throttle and the audit trail
- **Severity:** low
- **Status:** fixed - remediated on branch remediation/audit-2026-10-11; full gate green (typecheck, lint, verify:css, verify:illustrations, verify:tokens, verify:lib-fork, test:visual 12/12 with zero baseline updates, root + admin production builds).
- **Location:** `apps/admin/src/app/gate/route.ts:43-52` (and the audit rows written at `:66`, `:90-95`, `:144-149`), `apps/admin/src/lib/session.ts:22-27,42-50`, `apps/admin/src/lib/audit.ts:14-19,47-56`; contrast the hardened helper `apps/admin/src/lib/rate-limit.ts:11-25`
- **Principal:** unauthenticated attacker against `admin.getnayi.com`.
- **Boundary + result:** the "5 unlock attempts per 10 min per IP" throttle on `POST /gate` is keyed on `gate:attempt:ip:<attacker-chosen value>`, so rotating the header removes the only brake on guessing `ADMIN_ACCESS_KEY`. Separately, every `admin_audit_log.ip` and every gate audit row records the same attacker-chosen value, so the security log can be forged at will.
- **Why:** `getClientIp` in the gate route and `extractClientIp` in the audit helper both take `x-forwarded-for.split(",")[0]` with no `x-real-ip` / `x-vercel-forwarded-for` preference. The same app's `rate-limit.ts:11-25` documents exactly why that is wrong ("the RIGHTMOST entry is the last trusted hop, never the client-spoofable leftmost value") and the proxy uses that version (`proxy.ts:103`). Severity is capped because `ADMIN_ACCESS_KEY` is documented as `openssl rand -hex 32` (128-bit), so online guessing is infeasible regardless; the audit-integrity half is the durable issue.
- **Fix:** in `gate/route.ts` and `audit.ts`, replace the local `getClientIp`/`extractClientIp` with `ipKey(request)` from `@/lib/rate-limit` (already imported in `proxy.ts`), i.e. `x-real-ip` → `x-vercel-forwarded-for` → rightmost `x-forwarded-for`.

---

### [SEC-011] `creator_100` roster is readable by the public anon key
- **Severity:** low
- **Status:** fixed - remediated on branch remediation/audit-2026-10-11; full gate green (typecheck, lint, verify:css, verify:illustrations, verify:tokens, verify:lib-fork, test:visual 12/12 with zero baseline updates, root + admin production builds).
- **Location:** `supabase/migrations/202608230002_catalog_earnings_growth.sql:151-163`
- **Principal:** unauthenticated holder of the public anon key.
- **Boundary + result:** `GET /rest/v1/creator_100` returns the full roster of the paid creator programme — every member's `user_id` and join date. The companion earnings function was explicitly locked down for exactly this reason (`202609160001_tier0_security_fixes.sql:89-92`), but this table's select policy is `using (true)`.
- **Why:** `create policy creator_100_select … for select using (true);` (line 159-160) with no role restriction and no `is_admin()` gate, unlike every neighbouring policy in the same file.
- **Fix:** drop the `using (true)` policy and expose membership only through `get_creator_earnings_summary`, which already returns a self-scoped `isCreator100` boolean (`202609160001_tier0_security_fixes.sql:68`).

---

### [SEC-012] `security_event_log` is executable by `anon`, so the admin Security Events console can be forged
- **Severity:** low
- **Status:** fixed - remediated on branch remediation/audit-2026-10-11; full gate green (typecheck, lint, verify:css, verify:illustrations, verify:tokens, verify:lib-fork, test:visual 12/12 with zero baseline updates, root + admin production builds).
- **Location:** `supabase/migrations/202609300003_security_events_telemetry_fix.sql:14-17`, rendered by `apps/admin/src/app/api/security-events/route.ts:14-50`
- **Principal:** unauthenticated holder of the public anon key.
- **Boundary + result:** `POST /rest/v1/rpc/security_event_log {"p_event_type":"admin_login_failed","p_scope":"admin","p_key":"…","p_detail":{…}}` writes rows into the table the admin `/security` console renders, including the `admin_login_failed` / `gate_failed` / `rate_limit_blocked` counters that drive incident triage. No account or console row is created, so it is telemetry poisoning rather than privilege gain.
- **Why:** the migration is explicit that the function "must stay executable by the anon key (the proxy logs rate_limit_blocked before any session exists)" and that "the vocabulary CHECK is the only thing limiting what an unauthenticated caller writes" — i.e. the `event_type` allow-list at `:41-61` is the sole control, with no rate limit, no `detail` shape validation, and no way to attribute the writer.
- **Fix:** keep anon execute but make the RPC overwrite `p_key` with a server-derived value (never accept a caller-supplied actor key) and apply the same `shouldLog` coalescing inside SQL so one caller cannot inflate `count`.

---

### [SEC-013] `csp_reports` accepts unauthenticated inserts with `WITH CHECK (true)`
- **Severity:** low
- **Status:** fixed - remediated on branch remediation/audit-2026-10-11; full gate green (typecheck, lint, verify:css, verify:illustrations, verify:tokens, verify:lib-fork, test:visual 12/12 with zero baseline updates, root + admin production builds).
- **Location:** `supabase/migrations/202608300001_csp_reports.sql:36-39`, sink at `src/app/api/csp-report/route.ts:113-126`
- **Principal:** unauthenticated holder of the public anon key.
- **Boundary + result:** `POST /rest/v1/csp_reports` with an arbitrary body writes a row directly, bypassing the route's rate limit entirely (the route's 30/min bucket is at `csp-report/route.ts:89-92`, and its token/IP bucketing is irrelevant when PostgREST is called directly). Result is unbounded write amplification plus attacker-controlled `script_sample` / `blocked_uri` text landing in the same table operators use to triage CSP violations.
- **Why:** `create policy csp_reports_insert on public.csp_reports for insert with check (true);` — no role restriction, no rate limit, unlike the `for select using (false)` sibling on the line above.
- **Fix:** `REVOKE INSERT ON public.csp_reports FROM anon;` and let the Edge-runtime collector use the service-role client (it already holds `SUPABASE_SERVICE_ROLE_KEY` at `csp-report/route.ts:95`), or add a per-IP insert cap inside a SECURITY DEFINER wrapper.

---

### [SEC-014] `/api/vitals` is an unauthenticated log-forging sink
- **Severity:** low
- **Status:** fixed - remediated on branch remediation/audit-2026-10-11; full gate green (typecheck, lint, verify:css, verify:illustrations, verify:tokens, verify:lib-fork, test:visual 12/12 with zero baseline updates, root + admin production builds).
- **Location:** `src/app/api/vitals/route.ts:14-16,18-40,42-66`
- **Principal:** unauthenticated caller.
- **Boundary + result:** attacker-chosen `name`, `value`, `rating` and `page` strings are written verbatim to server stdout/log aggregation, up to 20 items × 8 KB per request, with no rate limit of its own (only the proxy's 300/min per IP). Result is log injection (forged "web-vital" lines, ANSI/newline smuggling into log viewers) and cheap log-volume exhaustion on a shared log pipeline.
- **Why:** the handler validates only the body size and that `body` is an array/object; `record()` at `:27-33` stringifies the caller fields with no charset filter, and there is no auth or IP-keyed budget (contrast every other route, which calls `rateLimit({key: ...ipKey(request)...})`).
- **Fix:** add `rateLimit({ key: \`vitals:ip:${ipKey(request)}\`, limit: 10, windowMs: 60_000 })` and strip control characters from `name`/`page` before logging, or drop the endpoint entirely in production (`record()` already special-cases a `NEXT_PUBLIC_VITALS_DEBUG` flag at call sites but the route itself is unconditional).

---

### [SEC-015] Unauthenticated `/api/version` and `/api/health` disclose deployment and infrastructure facts
- **Severity:** low
- **Status:** fixed - remediated on branch remediation/audit-2026-10-11; full gate green (typecheck, lint, verify:css, verify:illustrations, verify:tokens, verify:lib-fork, test:visual 12/12 with zero baseline updates, root + admin production builds).
- **Location:** `src/app/api/version/route.ts:17-27`, `src/app/api/health/route.ts:22-35`
- **Principal:** unauthenticated caller.
- **Boundary + result:** `GET /api/version` returns `VERCEL_DEPLOYMENT_ID` or `VERCEL_GIT_COMMIT_SHA`; `GET /api/health` returns per-integration `{supabase, redis, bunnyStream, bunnyStorage}` status, which tells an attacker exactly which mitigations are live (e.g. "redis: unconfigured" ⇒ the rate-limit store is per-instance memory, so every limit in this report is N× weaker).
- **Why:** neither route performs any authentication or rate limiting, and neither is excluded from the middleware matcher.
- **Fix:** return `{ build: <opaque sha prefix> }` at most, and reduce `/api/health` to a single boolean `ok` (keep the detail behind `requireAdmin`-style gating or `CRON_SECRET`).

---

### [SEC-016] The service-role key is referenced from the main app's Edge bundle, contradicting the documented isolation posture
- **Severity:** low
- **Status:** fixed - remediated on branch remediation/audit-2026-10-11; full gate green (typecheck, lint, verify:css, verify:illustrations, verify:tokens, verify:lib-fork, test:visual 12/12 with zero baseline updates, root + admin production builds).
- **Location:** `src/middleware.ts:34,207-214`, `src/lib/mfa-ticket.ts:24-36`, `src/lib/security-log.ts:94-98`, `src/app/api/csp-report/route.ts:44-50,94-108`, `src/lib/supabase/admin.ts:1-15`; policy statement at `AGENTS.md:88`
- **Principal:** depends on deployment configuration.
- **Boundary + result:** if `SUPABASE_SERVICE_ROLE_KEY` is present in the main Vercel project's environment, it is pulled into the Edge middleware bundle (where the code explicitly falls back to it for two HMAC keys at `middleware.ts:211` and `csp-report/route.ts:47`) and used for unauthenticated `security_events` / `csp_reports` writes. The key bypasses RLS entirely.
- **Why:** `AGENTS.md:88` states "keep service-role confined to server code in `apps/admin` only", yet the main app reads the same variable in five places, two of them inside the Edge runtime. Any client-reachable path through the Edge bundle to `process.env.SUPABASE_SERVICE_ROLE_KEY` would be total DB compromise.
- **Missing fact:** whether `SUPABASE_SERVICE_ROLE_KEY` is actually set on the main Vercel project (the code path is written to degrade gracefully when it is not, so it may be dev-only). `MFA_SIGNING_SECRET` and `CSP_REPORT_HMAC_KEY` exist precisely so the Edge fallback is unnecessary — `.env.example:25-37` says so.
- **Fix:** set `MFA_SIGNING_SECRET` and `CSP_REPORT_HMAC_KEY` in every environment and delete the `SUPABASE_SERVICE_ROLE_KEY` fallbacks at `middleware.ts:211` and `csp-report/route.ts:47`, so the Edge bundle provably contains no privileged key.

---

### [SEC-017] Main-app CSP allows `connect-src` to any https origin
- **Severity:** low
- **Status:** fixed - remediated on branch remediation/audit-2026-10-11; full gate green (typecheck, lint, verify:css, verify:illustrations, verify:tokens, verify:lib-fork, test:visual 12/12 with zero baseline updates, root + admin production builds).
- **Location:** `src/middleware.ts:242`
- **Principal:** any script that survives `script-src` (nonce + `strict-dynamic`) — i.e. a future injection, or a compromised dependency script already trusted by the nonce.
- **Boundary + result:** such a script can `fetch`/`sendBeacon` to any https host, exfiltrating DOM, cookies-adjacent state, or session-derived data off-origin. `script-src` is otherwise strict (nonce + `strict-dynamic`, no `unsafe-inline` in prod), so this is the one directive that undoes that work.
- **Why:** `connect-src 'self' https: wss: …` — `https:` makes the allowlist effectively universal. (For contrast, `script-src` lists three exact hosts at `:238`.)
- **Fix:** replace `https:` with the explicit set the app actually uses (`https://challenges.cloudflare.com`, `https://api.razorpay.com`, `https://vitals.vercel-insights.com`, the Bunny/Clarity/PostHog hosts).

---

### [SEC-018] Product Q&A exposes the asker's internal `userId` to anonymous readers
- **Severity:** low
- **Status:** fixed - remediated on branch remediation/audit-2026-10-11; full gate green (typecheck, lint, verify:css, verify:illustrations, verify:tokens, verify:lib-fork, test:visual 12/12 with zero baseline updates, root + admin production builds).
- **Location:** `supabase/migrations/20260913120000_product_questions.sql:31-34`, `src/app/api/products/[id]/questions/route.ts:30-46`
- **Principal:** unauthenticated reader of any product page.
- **Boundary + result:** `GET /api/products/[id]/questions` (and the underlying `product_questions` select) returns the stable internal `userId` of every question author to anyone, not just their `@username`. Internal ids are the join key used across the admin API (`apps/admin/src/app/api/...` everywhere reads `User.id`), so this hands out an enumerable identifier for account-targeted enumeration and correlation with any other id-leaking surface.
- **Why:** `create policy "product_questions readable by everyone" … using (true);` to `anon, authenticated`, and the route selects `userId` into the response at `questions/route.ts:32`.
- **Fix:** drop `userId` from the route's `select` (the denormalised `username` column already exists for exactly this), and/or narrow the policy to expose only the display fields via a view.

---

### [SEC-019] `GET /api/me/export` returns the entire personal dataset without the re-authentication the codebase mandates elsewhere
- **Severity:** low
- **Status:** fixed - remediated on branch remediation/audit-2026-10-11; full gate green (typecheck, lint, verify:css, verify:illustrations, verify:tokens, verify:lib-fork, test:visual 12/12 with zero baseline updates, root + admin production builds).
- **Location:** `src/app/api/me/export/route.ts:8-92`, contrast `src/app/api/me/verify-password/route.ts:7-16`
- **Principal:** any authenticated session holder (stolen cookie, shared device, XSS).
- **Boundary + result:** one GET returns profile, notification preferences, consent history, every video, product, comment, like, save, follow, follower, block, watch-progress row, 1000 interaction events, 500 notification-event payloads and every push endpoint host. There is no password re-auth and only a 3/hour limit keyed on the user id.
- **Why:** `verify-password` exists and is documented as "Re-authentication for destructive actions", and the account-lifecycle server actions are gated, but the single most comprehensive read in the app has no equivalent. A DPDP/GDPR export is exactly the payload an attacker wants from a hijacked session.
- **Fix:** require a recent `POST /api/me/verify-password` (e.g. a short-lived signed "recently re-authenticated" cookie, the same ticket scheme as `src/lib/mfa-ticket.ts`) before serving `/api/me/export`.

---

### [SEC-020] `/api/push/test` accepts a *third* definition of "is an admin", contradicting its own comment
- **Severity:** low
- **Status:** fixed - remediated on branch remediation/audit-2026-10-11; full gate green (typecheck, lint, verify:css, verify:illustrations, verify:tokens, verify:lib-fork, test:visual 12/12 with zero baseline updates, root + admin production builds).
- **Location:** `src/app/api/push/test/route.ts:26-45`, contrast `apps/admin/src/proxy.ts:202`, `apps/admin/src/lib/session.ts:116`, `apps/admin/src/lib/routes.ts:37`
- **Principal:** a user holding only an `admin_role` value (`LEGAL_EDITOR`, `CONTENT_ADMIN`, `MODERATOR`, …) but not `isAdmin` / `role = 'ADMIN'`.
- **Boundary + result:** the account can create a `Notification` row and trigger the push delivery pipeline (`push/test/route.ts:56-70`, service-role insert) even though the admin panel would bounce it to the main site. Blast radius is limited to a push addressed to the caller's own account, but it is a concrete "two answers to is-this-user-an-admin" gap of exactly the kind the file's own comment says it closed.
- **Why:** the predicate is `profile?.isAdmin === true || profile?.role === "ADMIN" || profile?.admin_role === "SUPER_ADMIN" || profile?.admin_role === "ADMIN"`, while every other gate in both apps uses only the first two (`proxy.ts:202`, `session.ts:116`).
- **Fix:** drop the two `admin_role` clauses so this route matches `requireAdmin()`/`requireAdminOrResponse()` exactly.

---

### [SEC-021] Non-constant-time comparison of the 6-digit TOTP in both apps
- **Severity:** info
- **Status:** fixed - remediated on branch remediation/audit-2026-10-11; full gate green (typecheck, lint, verify:css, verify:illustrations, verify:tokens, verify:lib-fork, test:visual 12/12 with zero baseline updates, root + admin production builds).
- **Location:** `src/lib/totp.ts:52-60`, `src/lib/supabase/mfa-actions.ts:168-175`, `apps/admin/src/lib/supabase/actions.ts:33-45`
- **Principal:** an attacker measuring response timing against the MFA endpoints.
- **Boundary + result:** nothing demonstrated — this is a deviation from the constant-time pattern used correctly everywhere else in the codebase (`src/lib/mfa-ticket.ts:50-55`, `apps/admin/src/lib/mfa-session.ts:47-52`, `src/app/api/webhooks/*/route.ts`).
- **Why:** `totpAt(secret, …) === cleaned` and `if (totpAt(profile.totpSecret, s * 30) === cleaned)` short-circuit on the first differing character. Over a network, with a 6-digit space and a ±1 window, the timing signal is far below the noise floor.
- **Fix:** compare with `crypto.timingSafeEqual` over fixed-length buffers for consistency with the rest of the auth code.

---

### [SEC-022] `GET /gate` claims the single-use token with GET-then-DEL, so two clients can both mint a gate ticket
- **Severity:** info
- **Status:** fixed - remediated on branch remediation/audit-2026-10-11; full gate green (typecheck, lint, verify:css, verify:illustrations, verify:tokens, verify:lib-fork, test:visual 12/12 with zero baseline updates, root + admin production builds).
- **Location:** `apps/admin/src/app/gate/route.ts:115-140`
- **Principal:** anyone who has observed or intercepted a valid one-time unlock token (referrer log, proxy log, shoulder-surf).
- **Boundary + result:** both racers receive an identical `gn_admin_gate` cookie bound only to their User-Agent hash. No privilege is gained over the legitimate holder; the effect is that the "single-use" property does not hold.
- **Why:** `kvGet` at `:115` then `kvDel` at `:123` are separate Upstash round-trips rather than an atomic `GETDEL`. The code acknowledges this at `:120-122` and argues the impact is cosmetic; I agree with that assessment — the token is 256 bits of entropy with a 5-minute TTL and the resulting ticket is UA-bound, not attacker-specific.
- **Fix:** use a single atomic `GETDEL` (`restCall(["GETDEL", key])`) so the one-time property is real.

---

### [SEC-023] Admin CSP ships `script-src 'unsafe-inline'` with no nonce, unlike the main app
- **Severity:** info
- **Status:** fixed - remediated on branch remediation/audit-2026-10-11; full gate green (typecheck, lint, verify:css, verify:illustrations, verify:tokens, verify:lib-fork, test:visual 12/12 with zero baseline updates, root + admin production builds).
- **Location:** `apps/admin/next.config.js:12-18`, contrast `src/middleware.ts:234-252`
- **Principal:** any HTML/JS injection into an admin-rendered string.
- **Boundary + result:** would be full script execution in the admin origin — i.e. every panel action, with the operator's live `sb-*` session. **I found no reachable injection point**: the only `dangerouslySetInnerHTML` in either app is the static JSON-LD block at `src/app/layout.tsx:181-184`, and all admin-rendered values (`admin_note`, comment `text`, video titles) go through normal JSX text nodes.
- **Why:** the admin app's policy predates the main app's per-request nonce work, so the two apps have diverged: the main app drops `'unsafe-inline'` and uses `strict-dynamic`; the admin app never did.
- **Fix:** port the per-request nonce CSP from `src/middleware.ts` into `apps/admin/src/proxy.ts` so a future injection in the panel is not automatically script execution.

---

### [SEC-024] `/api/events/batch` origin check is a no-op whenever `Origin` and `Referer` are both absent
- **Severity:** info
- **Status:** fixed - remediated on branch remediation/audit-2026-10-11; full gate green (typecheck, lint, verify:css, verify:illustrations, verify:tokens, verify:lib-fork, test:visual 12/12 with zero baseline updates, root + admin production builds).
- **Location:** `src/app/api/events/batch/route.ts:64-86`
- **Principal:** a non-browser client posting directly.
- **Boundary + result:** nothing beyond what the IP-keyed per-video/per-product throttles already bound; the telemetry-integrity consequences of this endpoint were already closed by `202609160001_tier0_security_fixes.sql` (service-role-only `increment_views_batch`) and by the per-IP product/profile/impression/coupon budgets at `events/batch/route.ts:109-115`.
- **Why:** `isAllowed` returns `true` for an empty string (`:68`), and `originOk = isAllowed(origin) || isAllowed(referer)` at `:77`, so with both headers stripped the check passes. The middleware's `allowedOrigin` (`src/middleware.ts:82`) has the same documented behaviour.
- **Fix:** require at least one of `origin`/`referer` to be present for `/api/events/batch`, or accept the endpoint as deliberately open and say so in the comment.

---

### [SEC-025] Admin `PATCH /api/users` lets any admin rewrite another admin's role and verification flag
- **Severity:** info
- **Status:** fixed - remediated on branch remediation/audit-2026-10-11; full gate green (typecheck, lint, verify:css, verify:illustrations, verify:tokens, verify:lib-fork, test:visual 12/12 with zero baseline updates, root + admin production builds).
- **Location:** `apps/admin/src/app/api/users/route.ts:90-174`
- **Principal:** any authenticated admin on the panel.
- **Boundary + result:** subject to the self-change guard (`id === auth.user.id`, `:104-106`) and the ADMIN-promotion block (`:113-118`), one admin can suspend, demote or un-verify a *peer* admin; `POST` on the same route can also grant a paid plan to anyone (`:183-249`). This is same-trust-tier peer action, so it is an authorisation-model observation rather than a privilege boundary crossing — but it means the panel has no separation between "moderator" and "super admin" beyond the `isAdmin || role === 'ADMIN'` boolean.
- **Why:** `requireAdminOrResponse` (`apps/admin/src/lib/session.ts:114-144`) resolves one boolean; there is no finer-grained permission model anywhere in `apps/admin/src/app/api/**`, despite `admin_role` existing as a column and being honoured in exactly one route (SEC-020).
- **Fix:** if peer-admin actions should require more than "is an admin", introduce the permission check that `admin_role` was evidently meant to carry and apply it consistently.