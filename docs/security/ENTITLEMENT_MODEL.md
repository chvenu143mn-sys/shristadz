# Entitlement Model

## Plans

Configuration lives in **one place**: `src/lib/entitlements.ts` → `PLAN_ENTITLEMENTS`.
Nothing else may compute limits. Duplicating a limit in the UI, the upload route, or the
admin panel is how entitlement drift starts.

| Plan | Videos / month | Max resolution | Analytics | Priority moderation | Verified badge |
|---|---|---|---|---|---|
| FREE | 4 | 720p | No | No | No |
| PRO | 20 | 1080p | Yes | Yes | Yes |
| ELITE | 1000 | 1080p | Yes | Yes | Yes |

Pricing (display only — the authoritative amount lives in `razorpayPlanCatalog`):
PRO ₹399/month standard, ₹99 launch. ELITE is invite-only.

## The rule that matters most

**Plan alone never grants access. Plan AND status together do.**

```ts
const ENTITLED_STATUSES = new Set(["ACTIVE"]);

export function entitlementsFor(sub: Subscription): Entitlements {
  if (!ENTITLED_STATUSES.has(sub.status)) return PLAN_ENTITLEMENTS.FREE;
  return planEntitlements(sub.plan);
}
```

A `PRO` user whose status is `PAST_DUE`, `CANCELLED`, `EXPIRED`, `REFUNDED` or
`CHARGEBACK` receives **FREE** entitlements. This is covered by tests across all six
non-entitled statuses (`src/lib/entitlements.test.ts`).

Without this rule, a lapsed subscription would keep Pro features forever, because the
`plan` column is only ever rewritten by a successful transition.

## Statuses

`NONE` · `ACTIVE` · `PAST_DUE` · `CANCELLED` · `EXPIRED` · `REFUNDED` · `CHARGEBACK`

## State machine

Enforced by `plan_status_next()` inside `apply_plan_event()`. An impossible transition
raises and the whole transaction rolls back.

```
NONE ──────► ACTIVE ──────► ACTIVE        (renewal)
              │  ▲
              │  └────────── PAST_DUE     (payment recovered)
              ├────────────► PAST_DUE     (payment failed / halted)
              ├────────────► CANCELLED    (cancel at period end)
              ├────────────► EXPIRED      (period ended)
              ├────────────► REFUNDED     (refund issued)
              └────────────► CHARGEBACK   (dispute)

PAST_DUE   ──► ACTIVE | CANCELLED | EXPIRED | CHARGEBACK
CANCELLED  ──► ACTIVE | EXPIRED | REFUNDED
EXPIRED    ──► ACTIVE                     (re-subscribe)
REFUNDED   ──► EXPIRED | ACTIVE
CHARGEBACK ──► EXPIRED
```

`EXPIRED → ACTIVE` is allowed only through a real transition (verified webhook or an
explicit admin grant). There is no path from any state directly back to `ACTIVE` that
skips `apply_plan_event()`.

## Renewal window

On `ACTIVE`, `planRenewsAt` rolls forward 30 days from the **later** of now and the
existing renewal. An early or duplicated webhook therefore cannot shorten a paid period.

## Quota model

Usage is a counter row, not a derived `COUNT(*)`, and it is reserved **before** the
expensive work happens.

```
gateVideoUpload(userId)
  ├─ creator approval (config-driven; absent setting = gate off)
  └─ reserveVideoUpload(userId)
       └─ reserve_video_upload(userId, limit)   ← atomic
```

`reserve_video_upload` uses a single statement:

```sql
insert into "UsageCounter" (...) values (...)
on conflict ("userId", period, metric)
do update set used = "UsageCounter".used + 1
  where "UsageCounter".used < p_limit
returning used into v_used;
```

The `WHERE` guard means a request that would exceed the limit updates **zero rows**, so
`v_used` stays null and the function returns `false`. Concurrent requests serialise on the
row lock, so N simultaneous uploads against 1 remaining slot produce exactly **one**
success. Proven in the live database:

```
call1=true, call2=false, used=1, after_release=true
```

### What counts as an upload

A slot is consumed when an upload **session is authorised**, not when a video publishes.
This is the conservative choice: it cannot be gamed by repeatedly starting uploads, and
the slot is returned when the upload never materialises.

Released on every failure path: Bunny video creation throws, or the session bind RPC
rejects. Not released on success. Covered by tests in
`src/app/api/videos/create-upload/route.test.ts`.

### Why not `User.videoCount`

That column is increment-only — nothing decrements it on delete or moderation removal —
and it includes `PENDING` and `REMOVED` videos. It is unusable as a quota source. The
product already does not trust it for display (profile RPCs recompute with `COUNT(*)`).

## Creator approval gate

Controlled by the `AppSetting` row `creator_approval_required`. **An absent row means the
gate is OFF**, which preserves existing behaviour.

To enable:

```sql
insert into public."AppSetting" (id, key, value)
values (gen_random_uuid()::text, 'creator_approval_required', 'true')
on conflict (key) do update set value = excluded.value;
```

When enabled, only `User.role = 'CREATOR'` may upload. The check reads the role from the
database, never from the client. On a read error the gate **fails closed**, because
"only approved creators upload" is the intent.

Approval itself is a role change through the admin panel (`PATCH /api/users`), which is
rate-limited and audit-logged. Admin promotion to `ADMIN` still requires two-admin
approval via the existing promotions workflow.
