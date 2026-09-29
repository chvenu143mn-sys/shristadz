# Subscription Lifecycle Alerts — design spec

> **Superseded (2026-09-30):** the transport details below (Resend, `RESEND_API_KEY`, `RESEND_FROM`) are historical.
> Transactional email now runs on **Zoho ZeptoMail** — see AGENTS.md "Email — Zoho ZeptoMail".

Date: 2026-09-28 · Status: awaiting user spec review
Scope owner: Job 2 of `docs/plans/2026-09-28-notification-roadmap.md`

## 1. Goal

Every paying user is told, on every channel that exists, when their money or their
access is affected:

| Event | In-app | Push | Email | When |
|---|---|---|---|---|
| Payment successful (first charge + every renewal) | ✅ | ✅ | ✅ | At the moment it happens |
| Subscription cancelled | ✅ | ✅ | ✅ | At the moment it happens |
| Expiry approaching (access ends / renews soon) | ✅ | ✅ | ✅ **Day 7, Day 3, Day 1 only** | In-app+push **daily** for the last 7 days; email 3× per cycle |

User-locked decisions: daily in-app+push for 7 days; email escalation ladder
Day 7/3/1 (not daily) to stay under Resend's free tier (3,000/mo + 100/day) and
avoid spam-complaint damage to domain reputation.

## 2. Current state (verified facts)

- No email infrastructure exists anywhere (Supabase auth emails only).
- Razorpay webhook (`src/app/api/webhooks/razorpay/route.ts`) maps events →
  `apply_plan_event` (ACTIVATED / RENEWED / PAST_DUE / CANCELLED / EXPIRED / REFUNDED);
  checkout verify (`src/app/api/billing/verify/route.ts`) applies ACTIVATED when the
  webhook has not yet bound the subscription. Exactly one ACTIVATED apply happens
  (verify applies only `if (!byRef)`).
- Plan state lives on `User` columns (`plan`, `planStatus`, `planRenewsAt`) — there is
  **no subscriptions table**. Valid: plans `FREE|PRO|GOLD|ELITE`, statuses
  `NONE|ACTIVE|PAST_DUE|CANCELLED|EXPIRED|REFUNDED|CHARGEBACK`.
- `Notification.type` is `text` with CHECK `Notification_type_check` =
  `LIKE,COMMENT,FOLLOW,MENTION,PRODUCT_UPDATE,PRICE_DROP,CREATOR_UPDATE,BRAND_OPPORTUNITY,POLICY_UPDATE,SECURITY,broadcast,legal`
  → a new value **must** be added to this CHECK (service_role bypasses RLS, not CHECK).
- Push fan-out: insert into `Notification` → trigger → `push_delivery_queue` →
  `send-push` edge fn (TYPE_PREF_MAP inside the function; unknown type ⇒ `prefKey undefined`).
- Bell/activity: unknown types fall back to `system` kind automatically
  (`KIND_MAP[type] ?? "system"`) → no activity-page change strictly required.
- No timezone column anywhere → assume **Asia/Kolkata (IST)** for all users (UPI product).
- Vercel cron pattern exists (`vercel.json` + `CRON_SECRET` bearer check in
  `src/app/api/cron/subscription-reconcile/route.ts`) — copy it.
- `User.email` column exists.

## 3. Design

### 3.1 New notification type
- `SUBSCRIPTION` added to `Notification_type_check` (migration).
- `data` payload: `{ kind: "payment_success" | "cancelled" | "expiring", plan, planName, renewsAt, daysLeft? }`.
- Activity deep-link: `SUBSCRIPTION → /settings/billing` (add case in `deepLink()`,
  activity page). Falls back to `system` kind (Bell icon) otherwise.
- Push: `SUBSCRIPTION` is **transactional — always delivered**, bypassing preference
  gating (explicit branch in `send-push`); no new user-facing pref key in v1.

### 3.2 Emission points
- **Shared helper** `src/lib/subscription-alerts.ts`:
  `notifySubscriptionEvent(userId, kind, { planName, renewsAt, daysLeft? })`
  → inserts the `Notification` row (service-role) and, when `RESEND_API_KEY` is set,
  sends the matching email. Returns `{ notified, emailed, error }` for logging.
- **Webhook route**: after a successful `applyPlanEvent` for `ACTIVATED` →
  `payment_success`; `RENEWED` → `payment_success`; `CANCELLED` → `cancelled`.
  Awaited but wrapped in try/catch — a Resend outage must never fail the webhook (200).
- **Verify route**: same emit after its conditional ACTIVATED apply (no double-send:
  verify emits only when it actually applied).
- **Not** emitted from `apply_plan_event` SQL itself (keeps one SQL write path untouched;
  admin manual grants/revokes deliberately silent in v1 — Job 4 covers admin→user alerts).

### 3.3 Daily expiry job
- New Vercel cron `subscription-reminders`, `30 3 * * *` UTC (= 09:00 IST) in `vercel.json`,
  route `src/app/api/cron/subscription-reminders/route.ts`, guarded by `CRON_SECRET`
  (same constant-time pattern as `subscription-reconcile`).
- Selection: `plan IN ('PRO','GOLD','ELITE') AND planStatus IN ('ACTIVE','CANCELLED')
  AND planRenewsAt BETWEEN now() AND now() + interval '7 days'`
  (CANCELLED still gets access until period end — its notice says "ends", not "renews").
- `daysLeft = calendar-day difference in IST`. Window: `1..7` for in-app+push;
  email only when `daysLeft ∈ {7, 3, 1}`.
- Kind `expiring`, title/body copy varies by daysLeft and by ACTIVE ("renews") vs
  CANCELLED ("ends").
- **Idempotency**: before insert, skip if a `SUBSCRIPTION`/`expiring` Notification
  already exists for that user created during the current IST day → cron re-runs and
  overlaps are safe. Email is sent only on the run that creates that day's row,
  and only on days 7/3/1 (crash-between-insert-and-email loses one email rather
  than duplicating it — acceptable).
- PAST_DUE (failed payment) messaging is **out of scope v1** (future dunning work).

### 3.4 Email layer
- `src/lib/email.ts` — zero-dependency Resend REST client (`fetch` to
  `https://api.resend.com/emails`, `Authorization: Bearer ${RESEND_API_KEY}`).
- Env (add to `.env.example`, no values): `RESEND_API_KEY`, `RESEND_FROM`.
- Degradation: if `RESEND_API_KEY` unset → `sendEmail` logs `skipped/no_api_key`
  and returns `{ok:false, skipped:true}`; in-app + push still fire. Job 6 wires the key.
- Test phase sender: `onboarding@resend.dev` (delivers only to the account's own
  address) — production requires getnayi.com domain DNS verification (user action, later).
- Templates: minimal inline-styled HTML (brand black/white, one accent), no images.
- Volumes: worst realistic case far under Resend free limits (100/day, 3,000/mo).

### 3.5 Copy (draft, plain English)
- Payment success — title `Payment successful`, body `You're on {planName}. {amount}
  charged — next renewal {date}.` / email subject `Your Getnayi payment — {planName}`
- Cancelled — title `Subscription cancelled`, body `Your {planName} won't renew.
  You keep access until {date}.` / subject `Your Getnayi subscription is cancelled`
- Expiring (in-app/push daily): D7 `Your plan renews in 7 days` · D3 `…in 3 days` ·
  D1 `…tomorrow` · D2–D6 body `Renews {date}. No action needed — it renews automatically.`
  · CANCELLED variant swaps "renews" → "access ends".
- Emails D7/D3/D1 subjects: `Your Getnayi plan renews in 7 days` / `…in 3 days` /
  `…tomorrow` (CANCELLED: `Your Getnayi access ends …`).

## 4. Files touched (expected)
- `supabase/migrations/2026-09-28-0003-*.sql` — widen `Notification_type_check`
- `src/lib/subscription-alerts.ts` (new) · `src/lib/email.ts` (new)
- `src/app/api/webhooks/razorpay/route.ts` · `src/app/api/billing/verify/route.ts`
- `src/app/api/cron/subscription-reminders/route.ts` (new) · `vercel.json`
- `src/app/(main)/activity/page.tsx` (deepLink case) · `supabase/functions/send-push/index.ts`
  (transactional branch) · `.env.example`
- Tests: day-window math, dedupe/idempotency, notify helper (mocked fetch), webhook emit wiring

## 5. Verification plan
- Unit gates: `typecheck`, `lint`, `verify:css/illustrations/tokens`, `test`, `test:visual`
  (activity page touch → visual suite compulsory).
- Live checks (read-only queries + one self-addressed test): migration applied;
  synthetic expiring user → cron route produces exactly 1 row/day and 3 emails/cycle;
  webhook fire → payment_success row.
- **Full E2E pass only after ALL roadmap jobs complete; final step = live Resend send
  test** (user instruction 2026-09-28).

## 6. Open items (user)
- Resend account + API key (Job 6).
- Later: getnayi.com DNS records at Resend for production sending.
