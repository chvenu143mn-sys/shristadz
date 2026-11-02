# Getnayi — 6-Axis Codebase Audit

**Date:** 2026-10-11
**Target:** `C:\Users\venug\OneDrive\Desktop\SHRISTY` (commit as working tree)
**Surface:** ~640 TS/TSX source files (~70k lines) · 155 API route handlers (97 main + 58 admin) · 150 SQL migrations · 28 stylesheets · main app (`src/`) + admin panel (`apps/admin/src`) + `apps/design-lab`

---

## Executive summary

**175 distinct findings across 6 axes.** Every finding cites a `path:line` that was opened and read. No speculative findings; items that depend on infra not visible in the repo are marked `needs-validation` and carry no severity.

*(Counted from the `###` blocks in the six detail reports: 177 total, minus 2 that are negative-result notes — `TODO-022` and `TODO-023` both record a category as clean — giving 175 actionable findings. 7 of the 175 are `needs-validation` and carry no severity.)*

| Axis | File | Count | critical | high | medium | low | info |
|---|---|---|---|---|---|---|---|
| Bugs & correctness | `bugs.md` | 28 | — | 3 | 14 | 8 | 3 |
| Security | `security.md` | 25 | 0 | 2 | 6 | 10 | 5 (+2 n/v) |
| Accessibility & design rules | `a11y-design.md` | 43 | — | 11 | 20 | 10 | 1 |
| Performance | `performance.md` | 35 | — | 5 | 17 | 11 | 2 |
| Tech debt | `tech-debt.md` | 23 | — | 4 | 13 | 4 | 2 |
| TODOs / stubs / dead code | `todos-stubs.md` | 21 | — | 2 | 6 | 11 | 4 |
| **Total** | | **175** | **0** | **27** | **76** | **54** | **17** |

**No critical findings.** That is a real result, not a soft one — the admin app's 58 service-role routes all call `requireAdminOrResponse` (58/58), both webhooks verify HMAC before acting, cron routes use constant-time bearer compare, no secrets are in tracked files, and all 249 `SECURITY DEFINER` declarations carry a `search_path`. The codebase is disciplined. The problems are concentrated in a handful of repeatable shapes.

---

## The five things to fix first

### 1. MFA can be permanently defeated by anyone holding a session — `src/app/api/auth/mfa/route.ts`

Two defects in one file:

- **`:61-67`** — when TOTP is already enabled, `POST` returns `otpauthUrl: otpauthUri(profile.totpSecret, ...)`, embedding the **live TOTP seed** in the response body. MFA's entire purpose is to protect an account whose session has been stolen; this endpoint lets a stolen session extract the seed and mint valid codes forever, making the second factor permanently forgeable. Requires an existing session — so not critical — but it nullifies the control it sits behind.
- **`:130-160`** — the `disable` action verifies a 6-digit TOTP with **no rate limit**. Every sibling branch (`verify` at `:94`, `recovery-codes` at `:165`, setup at `:16`/`:39`) is limited; this one isn't. 10⁶ codes, no limiter.

Smallest fix: delete the `otpauthUrl` return at `:65` (return only `{ enabled, emailOtpEnabled }`), and add the `MFA_VERIFY` limiter to the `disable` branch before line 144.

### 2. Viewer-scoped markdown is served under a public CDN cache — `src/app/api/markdown/route.ts:12-21`

`mdResponse()` sets `Cache-Control: public, s-maxage=300, stale-while-revalidate=3600` with `Vary: User-Agent` — **and no `Vary: Cookie`**. The route delegates to viewer-scoped RPCs (`get_video_detail`, `get_user_profile_by_username`), which gate on the *requesting* user's follow state. `export const dynamic = "force-dynamic"` prevents prerendering but does not stop the Vercel edge from caching a viewer-scoped body for 5 minutes and replaying it to an anonymous visitor.

Smallest fix: `mdResponse` takes the Supabase session into account — either add `Vary: Cookie`, or make the cache header `private, no-store` for the viewer-scoped paths and keep `public` only for `homeMarkdown()`.

### 3. The admin panel's keyboard focus ring is invisible — `apps/admin/src/app/globals.css:29`

```css
:focus-visible { outline: 2px solid rgba(255,255,255,0.14); }
```

Over the `#000000` canvas that composites to `#242424` → **1.35:1**. WCAG 2.1 SC 1.4.11 requires **3:1** for non-text UI components, and this is the *only* focus indicator in the entire admin app. The main app's equivalent is 16.75:1. Every keyboard user navigating the panel is flying blind. The same file's `::selection { background: rgba(159,255,0,0.25) }` (`:24`) is a neon lime `#9FFF00` that appears nowhere in the design system — separately logged as `DESIGN-016`.

### 4. `src/lib` is forked into `apps/admin/src/lib` and 16 of 18 copies have silently diverged

Verified by MD5 across all 18 same-path modules:

| Status | Modules |
|---|---|
| Byte-identical | `supabase/admin.ts`, `supabase/client.ts` |
| **Diverged** | `bunny.ts`, `email.ts`, `kv.ts`, `mfa-session.ts`, `rate-limit.ts`, `rate-limit-store.ts`, `recovery-codes.ts`, `routes.ts`, `security-log.ts`, `session.ts`, `totp.ts`, `turnstile.ts`, `utils.ts`, `validate.ts`, `supabase/actions.ts`, `supabase/server.ts` |

This is the root cause of several findings elsewhere in this report. Three of the IP-trust-order divergences the auditors found independently (`apps/admin/src/lib/session.ts:22-27`, `apps/admin/src/app/gate/route.ts:43-47`) exist *because* `rate-limit.ts`/`session.ts` were copied instead of shared. `src/lib/supabase/server.ts` lost the admin app's `cache()` wrapper — a double `auth.getUser()` on every `(main)` load.

Smallest fix: extract these into one shared package (or a `src/shared/` tree with a build alias for the admin app) and delete the copies. Do it before more drift accrues — the divergence is already load-bearing.

### 5. Service-role grants leak user-editable columns — `supabase/migrations/202609260001_restore_user_client_grants.sql:36`

The table-level `UPDATE` grant on `User` has no column restriction, so a logged-in user can write **their own** `isVerified` (self-granting the Verified badge through PostgREST) and `email` (desynchronising it from `auth.users`, which the admin OTP login and subscription mail both key off). A later migration hardened `role`/`isAdmin`/`plan`/`admin_role` with triggers — `isVerified` and `email` were missed.

Smallest fix: `REVOKE UPDATE ON "User" FROM authenticated;` then `GRANT UPDATE (<safe columns>) ON "User" TO authenticated;`, or add trigger guards matching the existing pattern at `202608090001_moderation_hardening.sql:61-82`.

---

## Recurring shapes (fix the shape, not the instance)

These six patterns account for a large share of the 175. Each is cheap to fix once:

1. **Escape gaps in PostgREST `.or()` filters** — 9 audited sites, 1 missing the escape (`apps/admin/src/app/api/reports/route.ts:35`). Every other route got it right, which is what makes this one dangerous: it looks identical to the safe ones.
2. **IP trust-order drift** — three different `x-forwarded-for` trust orders across `src/lib/rate-limit.ts`, `apps/admin/src/lib/session.ts:22`, and `apps/admin/src/app/gate/route.ts:43`. The admin gate rate-limit uses the *spoofable leftmost* entry on the `ADMIN_ACCESS_KEY` unlock endpoint.
3. **Three coexisting error envelopes** — `src/lib/http.ts:40-50` defines `apiError()` with a `requestId`; it is used in **4 of 155 routes**. Clients consequently read `error.message` off string envelopes, and every server diagnostic is silently replaced with a generic string.
4. **60 sequential RPCs in a `for` loop** — `src/app/api/products/[id]/dupes/route.ts:80-90` fires `video_visibility_ok` 60 times serially (~61 RTTs, 2.5–5s TTFB). The admin analytics endpoints do the same at larger scale: 5,000 + 5,000 rows (`apps/admin/src/app/api/intent/route.ts:34`) and 50,000 rows (`apps/admin/src/app/api/analytics/route.ts:27`) aggregated in JS to render 50.
5. **No `jsx-a11y` in the lint config** — `eslint.config.mjs` enables zero accessibility rules, and `verify:tokens.mjs:89` only checks `--xx: <literal>` inside two CSS globs. That leaves ~120 raw hex in ordinary CSS declarations, ~65 in TSX, 55 raw `z-index` values, and all 24 a11y findings **outside every existing gate**. The gates this project built are good; they have a blind spot exactly where this audit found its most findings.
6. **Unplanned features shipped with their UI** — the scheduled-post worker was never built (`supabase/migrations/202609250005_scheduled_posts.sql:3`), so posts sit `PENDING` forever while `/help` promises auto-publish. The admin `api-keys` page mints a literal `(demo placeholder) gn_live_...` string. The `support` page hardcodes `[]`, making its whole UI unreachable. The pricing page ships three **fabricated named testimonials** as the live default (`src/lib/pricing-config.ts:25`) — that one is a legal exposure, not just tech debt.

---

## Clean results worth recording

Negative findings that took work to establish:

- **58/58** admin API routes call `requireAdminOrResponse`. No unguarded admin surface.
- Both webhooks (Bunny, admin) verify HMAC *before* acting; Bunny additionally enforces an IP allowlist and a replay fingerprint.
- No secrets in tracked files (`git ls-files` shows only the two `.env.example` files). No `dangerouslySetInnerHTML` on user content.
- All 249 real `SECURITY DEFINER` declarations have an explicit `search_path`.
- Zero unused CSS classes across all 30 stylesheets. Every one of the 155 API routes has a caller except five, which are listed in `todos-stubs.md`.
- The SP2 performance campaign (closed 2026-10-08) genuinely landed: this audit found **no regressions** in it. The performance findings above are all in code it never touched — which is itself the finding.

---

## Coverage and method

Six independent read-only agents, one per axis, each given the binding project rules (`AGENTS.md`, `DESIGN.md`, `src/design-system/`) and a hard evidence contract: cite `path:line` actually opened; no speculation about infra; no restating what passing tooling already enforces; dedupe by root cause; severity capped at demonstrated impact. Agents were forbidden from editing, creating, or deleting any repo file.

**Sampling is not exhaustive.** 175 findings came from ~70k lines scanned by pattern-guided reading, not line-by-line review. They are real and cited, but they are a *floor*, not a ceiling. The `needs-validation` items (7 total) each name the specific external fact that would settle them — Vercel/Cloudflare/Bunny/Supabase platform behaviour that is not visible in this repo.

The highest-stakes claims were independently re-verified by the coordinator before publication: the MFA secret disclosure and missing limiter (`src/app/api/auth/mfa/route.ts:61-67`, `:130-160`), the admin focus-ring contrast (`apps/admin/src/app/globals.css:29`, computed at 1.35:1 with the WCAG formula), the markdown cache headers (`src/app/api/markdown/route.ts:12-21`), and the 18-module lib fork (MD5 across every same-path module).

---

## Appendix

Full finding-by-finding detail, one `###` block per item with location, impact, and fix:

- [`bugs.md`](./bugs.md) — 28 findings
- [`security.md`](./security.md) — 25 findings
- [`a11y-design.md`](./a11y-design.md) — 42 findings
- [`performance.md`](./performance.md) — 35 findings
- [`tech-debt.md`](./tech-debt.md) — 23 findings
- [`todos-stubs.md`](./todos-stubs.md) — 23 findings
