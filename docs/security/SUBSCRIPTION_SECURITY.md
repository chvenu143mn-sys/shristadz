# Subscription & Payment Security

Scope: the paid creator subscription (Creator Pro / Elite) on Getnayi.
Audience: engineers and operators maintaining billing.
Status: implemented 2026-09-16; see "Known gaps" at the end for what is **not** done.

## The one rule

**The server determines. The client displays.**

No request body, query parameter, cookie, `localStorage` value, React state, hidden field,
disabled button, or URL segment is ever accepted as authoritative for:

plan · plan status · payment status · payment amount · currency · billing period ·
upload quota · remaining uploads · analytics permission · feature access · trial state ·
role · admin status

Every protected operation re-derives these from the database.

## Trust boundaries

| Component | Trusted for | Not trusted for |
|---|---|---|
| Browser / PWA | nothing security-relevant | plan, quota, payment state, price, role |
| Future mobile clients | nothing | same as browser — hostile by assumption |
| Creator | ownership of their own content (verified server-side) | their own plan or quota values |
| Admin | privileged actions **with** an audit trail | self-promotion (blocked); plan edits require a reason |
| Razorpay | payment truth **after** HMAC verification | identity binding, plan choice, amounts |
| Webhook delivery | nothing until signature verified | event authenticity, ordering, uniqueness |
| Database | authoritative state | client writes to protected columns (trigger-enforced) |
| Bunny Stream | storage/transcode | upload authorization |

## Authoritative sources

There is exactly **one** source of truth per fact. Do not duplicate these.

| Fact | Source |
|---|---|
| Current plan / status / period | `User.plan`, `User."planStatus"`, `User."planRenewsAt"` |
| Entitlements (limits, features) | `src/lib/entitlements.ts` (`PLAN_ENTITLEMENTS`) |
| Upload usage this month | `UsageCounter` row for (`userId`, `YYYY-MM`, `video_upload`) |
| Purchasable plans + prices | `src/lib/subscriptions.ts` (`razorpayPlanCatalog`) |
| Payment events | `webhook_events` (unique on `source` + `provider_event_id`) |
| Subscription history | `PlanEvent` (append-only) |

## Enforcement points

Every one of these is server-side. Removing any of them breaks the model.

| Control | Location |
|---|---|
| Plan columns unwritable by clients | column-level `REVOKE UPDATE` + `tr_user_plan_protect` trigger |
| Single transition path | `apply_plan_event()` (service_role only) |
| Valid transitions only | `plan_status_next()` called inside `apply_plan_event()` |
| Upload approval + quota | `gateVideoUpload()` → `reserve_video_upload()` |
| Quota atomicity | `ON CONFLICT ... WHERE used < limit` row lock |
| Analytics entitlement | `canViewAnalytics()` in the API route and the page |
| Webhook authenticity | HMAC-SHA256 over the raw body, `timingSafeEqual` |
| Webhook idempotency | unique index on (`source`, `provider_event_id`) |
| Amount/currency validation | webhook compares against `razorpayPlanCatalog()` |
| Access expiry | `reconcile_subscriptions()` (6-hourly cron) |
| Audit trail | `PlanEvent` + `admin_audit_log` |

## Privilege model

All subscription functions are `service_role` only (verified in `pg_proc.proacl`):

`apply_plan_event` · `find_user_by_plan_ref` · `reserve_video_upload` ·
`release_video_upload` · `reconcile_subscriptions` · `subscription_consistency_report`

`plan_status_next(text)` is executable by `anon` — it is a pure immutable helper that
reads no data and returns the legal next states. It leaks nothing.

## RLS and grants

`PlanEvent` and `UsageCounter` are RLS-enabled with **no policies** and
`REVOKE ALL FROM anon, authenticated`, so they are default-deny.

Grants are explicit by **role name**, not `FROM PUBLIC`. Supabase's default ACL grants
`anon`/`authenticated` privileges on new public tables, which makes `REVOKE ... FROM PUBLIC`
a no-op — a trap that has bitten this codebase before.

## Known gaps

Stated plainly so nobody assumes coverage that does not exist:

1. **Core-table RLS is not verifiable from the repo.** `User`, `Video`, `ProductLink`,
   `VideoUpload` and others were provisioned out-of-band; their `ENABLE ROW LEVEL SECURITY`
   statements are not in `supabase/migrations/`. Protection relies on triggers and
   column-level revokes that *are* in the repo.
2. **Rate limits degrade under a Redis outage.** `rate-limit-store.ts` falls back to
   per-process memory, so limits are not global across serverless instances when Upstash
   is unreachable. Logged as `[rate-limit] Upstash unavailable`.
3. **No CSRF token.** Protection is `SameSite=Lax` plus the `Origin`/`Sec-Fetch-Site`
   check in middleware. State-changing requests without `Origin` are still allowed for
   server-to-server callers (webhooks, cron) by design.
4. **`get_video_social_proof` is anon-callable** — intentional; it renders on the public
   video page. It returns aggregates only.
5. **Trial and coupon logic do not exist.** There is nothing to abuse yet; if either ships,
   eligibility must be server-authoritative (never a client boolean).
