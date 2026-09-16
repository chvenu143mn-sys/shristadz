# Subscription Threat Model

Method: OWASP API Security Top 10 as the baseline, ASVS 5.0 for verification depth, plus
the subscription-specific abuse cases from the 58-phase audit brief.

Each row states the attack, the control, and **the test that proves the control works**.
A control without a test is listed under Known Gaps instead.

## Attack surface

| Endpoint / object | Exposure | Auth | Entitlement |
|---|---|---|---|
| `/api/videos/create-upload` | authenticated | session | approval + quota |
| `/api/creator/videos/[id]/analytics` | authenticated | session | analytics (PRO) |
| `/api/webhooks/razorpay` | public | HMAC | n/a (service_role downstream) |
| `/api/webhooks/bunny` | public | HMAC + IP allowlist | n/a |
| `/api/cron/subscription-reconcile` | public | `CRON_SECRET` bearer | n/a |
| `/api/r/affiliate` | public | none (intentional) | rate limited |
| `/api/events/batch` | public | none (beacon) | throttled |
| admin `PATCH/POST /api/users` | admin panel | session + admin + MFA + gate | `ADMIN_API` rate limit |
| `User.plan`, `.*planStatus` | via API | — | column REVOKE + trigger |
| `PlanEvent`, `UsageCounter` | via API | — | RLS deny-all + REVOKE ALL |

## OWASP API Top 10 mapping

### API1 — Broken Object Level Authorization (BOLA)

**Attack:** request another creator's analytics or earnings.

- `get_video_analytics(p_video_id)` enforces `v."creatorId" = auth.uid()` internally and
  returns null for non-owners → the route 404s.
  *Test:* `analytics/route.test.ts` "404s an entitled user asking for a video they do not own".
- `get_creator_earnings_summary(p_creator_id)` previously had **no** ownership check and
  was granted to `anon`. **Fixed** — now returns null unless
  `auth.uid() = p_creator_id` or `service_role`, and `anon` is revoked.
- `get_brand_dashboard(p_brand_user_id)` leaked brand metrics to anyone, with zero callers.
  **Dropped.**

### API2 — Broken Authentication

**Attack:** act without a valid session.

Every subscription endpoint calls `getCurrentUser()` or `supabase.auth.getUser()` first.
The webhook has no session by design and is authenticated by HMAC instead.

### API3 — Broken Object Property Level Authorization

**Attack:** write your own `plan` / quota / role.

- Column-level `REVOKE UPDATE (plan, "planStatus", ...) ON "User" FROM anon, authenticated`.
- `tr_user_plan_protect` raises for any non-`service_role` write to a plan column.
- `UsageCounter` and `PlanEvent` have `REVOKE ALL FROM anon, authenticated`.
- `User.role` / `isAdmin` were already protected by `protect_user_roles`.

### API4 — Unrestricted Resource Consumption

**Attack:** exhaust quota, storage, or transcoding budget.

- `reserve_video_upload()` is atomic; the limit comes from server config.
  *Proven live:* one success against one remaining slot under concurrency.
- `UPLOAD` rate limit 5/hour per user **and** per IP.
- Flat 20/day cap retained above the plan cap.
- `MAX_FILE_SIZE` 2 GB, cover 5 MB, captions 256 KB.
- Bunny webhook rejects >600s duration.

### API5 — Broken Function Level Authorization

**Attack:** call an admin function as a normal user.

- All subscription SQL functions are `service_role` only (verified in `pg_proc.proacl`):
  `apply_plan_event`, `reserve_video_upload`, `release_video_upload`,
  `reconcile_subscriptions`, `subscription_consistency_report`, `find_user_by_plan_ref`.
- Admin routes require `requireAdminOrResponse`; the panel additionally enforces gate
  cookie → session → admin → MFA → idle timeout.
- `apply_plan_event` is **not** reachable via PostgREST with a user JWT.

### API6 — Unrestricted Access to Sensitive Business Flows

**Attack:** grant yourself Pro, or inflate the numbers Pro is sold on.

- Plan changes happen only through a verified webhook or an admin action.
- `store_click` / `product_open` (which feed CTR and the earnings ledger) are now throttled
  per IP + product, with one budget per product so alternating types cannot double it.
  *Test:* 5 cases in `events-validate.test.ts`.
- `increment_views_batch` was anon-callable and blindly incremented any video's views.
  **Fixed** — `service_role` only, called via the admin client.

### API8 — Security Misconfiguration

- Webhooks and cron routes **fail closed** when their secret is unset (503 / 401).
- Turnstile's origin was missing from `script-src`, `frame-src` and `connect-src`, so our
  own CSP would have blocked the widget. **Fixed.**
- `NEXT_PUBLIC_RETICLE_TOKEN` was a credential inlined into the client bundle.
  **Fixed** — passed as a server prop.

### API9 — Improper Inventory Management

Every subscription endpoint, table, and function is documented in
`SUBSCRIPTION_SECURITY.md`. Three dead items were removed rather than left to rot:
`get_brand_dashboard`, `/api/cohorts/d7`, an admin report-audit route that queried a
non-existent table.

### API10 — Unsafe Consumption of Third-Party APIs

- Razorpay payloads are never trusted for identity, plan, amount, or currency.
- Signature verified over the raw body with `timingSafeEqual`.
- The user is resolved by *our stored* `planRef`, not the payload's note.

## Subscription-specific abuse cases

| # | Attack | Control | Test |
|---|---|---|---|
| 1 | Free user calls premium API | `canViewAnalytics` → 403 before the query runs | `analytics/route.test.ts` asserts `rpcCalled === 0` |
| 2 | Bypass video limit by calling the upload API directly | gate runs server-side in the route, not the UI | `create-upload/route.test.ts` gate suite |
| 3 | Race two uploads on the last slot | atomic `WHERE used < limit` | live DB proof + route tests |
| 4 | Forge a payment success | HMAC over raw body | 4 authenticity tests |
| 5 | Replay a webhook | unique `(source, provider_event_id)` | duplicate test |
| 6 | Tamper the amount | compare to `razorpayPlanCatalog` | amount + currency tests |
| 7 | Attach a payment to another account | resolve by `planRef`, note is only a fallback | "resolves the user by plan ref" test |
| 8 | Move to a status the machine forbids | `plan_status_next` raises, txn rolls back | enforced in SQL |
| 9 | Keep Pro after expiry | `ENTITLED_STATUSES` = ACTIVE only | 6 status cases |
| 10 | Keep Pro when a webhook is lost | 6-hourly `reconcile_subscriptions` | 5 cron route tests |
| 11 | Inflate a competitor's clicks | per-IP+product throttle | 5 throttle tests |
| 12 | Inflate any video's view count | `increment_views_batch` service_role only | ACL verified in `pg_proc` |
| 13 | Write your own plan via PostgREST | column REVOKE + trigger | ACL verified |
| 14 | Grant yourself Pro as an editor-level admin | full-admin check aligned with the panel | `push/test` fix |
| 15 | CSRF via a missing `Origin` | `Sec-Fetch-Site: cross-site` rejected | middleware change |

## Adversarial checks performed

Run against the live database and the test suite — **never** against production data with
destructive intent:

- Confirmed `get_creator_earnings_summary` and `increment_views_batch` are no longer
  callable by `anon` (read `pg_proc.proacl`).
- Confirmed `get_brand_dashboard` no longer exists.
- Confirmed every subscription function is `service_role` only.
- Confirmed the quota function returns exactly one success on the last slot, and that
  release restores it.
- Confirmed `subscription_consistency_report()` returns all-zero on the current live data.

## Known gaps (no test, therefore not claimed)

1. **Trial abuse** — no trial feature exists, so there is nothing to abuse yet. If a trial
   ships, eligibility must be server-authoritative, never a client boolean.
2. **Coupon abuse** — same; no coupon system exists.
3. **Core-table RLS** — `User`/`Video`/`VideoUpload` RLS was provisioned out-of-band and
   is not verifiable from the repo. Protection relies on triggers and column revokes that
   *are* in the repo.
4. **Rate limits under Redis outage** — falls back to per-process memory, so limits are not
   global across serverless instances.
5. **No CSRF token** — reliance is `SameSite=Lax` plus the origin check.
6. **`get_video_social_proof`** — anon-callable by design (public video page), aggregates only.
