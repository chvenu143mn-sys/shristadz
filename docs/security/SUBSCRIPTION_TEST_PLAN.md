# Subscription Test Plan

Verification status for the subscription hardening work.
Last run: 2026-09-16.

A control is only listed as verified if a command in this document was actually run and
passed. Anything asserted but untested appears under **Unverified** at the end.

## How to run

```bash
npm run typecheck                        # tsc --noEmit
npm run test                             # vitest (whole suite)
npm run lint
npm run verify:css
npm run verify:illustrations
```

Targeted:

```bash
npx vitest run src/lib/entitlements.test.ts
npx vitest run src/app/api/cron/subscription-reconcile/route.test.ts
npx vitest run src/app/api/videos/create-upload/route.test.ts
npx vitest run src/app/api/creator/videos
```

Database checks are read-only SQL against the live project (see Verify Database below).

## 1. Entitlements — `src/lib/entitlements.test.ts`

| Case | Expected | Status |
|---|---|---|
| ACTIVE + PRO | PRO limits | pass |
| ACTIVE + ELITE | ELITE limits | pass |
| PAST_DUE + PRO | FREE limits | pass |
| CANCELLED + PRO | FREE limits | pass |
| EXPIRED + PRO | FREE limits | pass |
| REFUNDED + PRO | FREE limits | pass |
| CHARGEBACK + PRO | FREE limits | pass |
| NONE | FREE limits | pass |

The non-ACTIVE cases are the important ones. A `PRO` row that is `PAST_DUE` must not keep
Pro features; that is what makes a lapsed payment actually revoke access.

## 2. Upload quota & creator gate — `create-upload/route.test.ts`

| Case | Expected | Status |
|---|---|---|
| Unauthenticated | 401 | pass |
| Over plan cap | 403, Bunny never called | pass |
| Within cap | approved, slot reserved | pass |
| Bunny create throws | 502 **and slot released** | pass |
| Session bind fails | error **and slot released** | pass |
| Gate on, role ≠ CREATOR | 403, no reservation | pass |
| Gate on, role = CREATOR | proceeds | pass |
| Gate setting read fails | fails closed (403) | pass |
| Gate row absent | gate off, proceeds | pass |

The "Bunny never called" assertion matters: it proves the gate runs **before** the
expensive side effect, not after it.

## 3. Quota atomicity — live database

Read-only proof that concurrent reservations cannot oversubscribe the last slot:

```sql
-- used=0, limit=1
select public.reserve_video_upload('<uuid>', 1) as call1;  -- true
select public.reserve_video_upload('<uuid>', 1) as call2;  -- false
select used from public."UsageCounter"
 where "userId"='<uuid>' and metric='video_upload';        -- 1
select public.release_video_upload('<uuid>');              -- true
```

Observed: `call1=true, call2=false, used=1, after_release=true`.

The second call updates zero rows because the `WHERE "UsageCounter".used < p_limit` guard
fails, so it returns `false` rather than oversubscribing.

## 4. Cron route — `subscription-reconcile/route.test.ts`

| Case | Expected | Status |
|---|---|---|
| No `Authorization` header | 401, no RPC executed | pass |
| Wrong bearer token | 401, no RPC executed | pass |
| `CRON_SECRET` unset | 401 (fails closed) | pass |
| Valid token | 200, `reconcile_subscriptions` called, report twice | pass |
| RPC error | 500 | pass |

"no RPC executed" is asserted on the unauthenticated paths, so a future refactor that
moves the auth check after the mutation will fail the test.

## 5. Webhook authenticity

| Case | Expected |
|---|---|
| Missing signature header | 401, no state change |
| Wrong signature | 401 |
| Tampered body after signing | 401 (HMAC is over raw bytes) |
| Duplicate event id | 200, `duplicate: true`, no second effect |
| Amount mismatch | 200, rejected, recorded |
| Currency mismatch | 200, rejected, recorded |
| Unknown plan id | rejected and recorded (not silently ignored) |
| Unknown event type | 200, ignored |
| Unresolvable user | 200, `unresolved: true`, recorded |
| Processing error | 500 (so the provider retries) |

## 6. Analytics authorization

| Case | Expected |
|---|---|
| Free user | 403, `rpcCalled === 0` |
| Entitled user, own video | 200 |
| Entitled user, someone else's video | 404 |
| Unauthenticated | 401 |

`rpcCalled === 0` on the free-user path proves the entitlement check runs before the
database query, not after.

## 7. Database ACL (run to confirm)

```sql
select p.proname, coalesce(p.proacl::text,'(default)') as acl
from pg_proc p join pg_namespace n on n.oid=p.pronamespace
where n.nspname='public'
  and p.proname in ('apply_plan_event','find_user_by_plan_ref','reserve_video_upload',
                    'release_video_upload','reconcile_subscriptions',
                    'subscription_consistency_report','plan_status_next')
order by p.proname;
```

Expected: every function shows only `postgres` and `service_role` — except
`plan_status_next`, which also shows `anon`/`authenticated` (pure helper, leaks nothing).

Confirmed 2026-09-16 — all subscription functions `service_role`-only.

Column-level protection:

```sql
select grantee, privilege_type, column_name
from information_schema.column_privileges
where table_name = 'User' and column_name in ('plan','planStatus','planRenewsAt')
order by grantee, privilege_type;
```

Expected: no `UPDATE` grant on those columns for `anon` or `authenticated`.

## 8. Consistency report (health check)

```sql
select public.subscription_consistency_report();
```

Observed 2026-09-16: all counters zero.

Interpretation when non-zero:

| Field | Meaning | Action |
|---|---|---|
| `activeWithNoRenewal` | ACTIVE with null `planRenewsAt` | investigate; cannot be reconciled automatically |
| `paidPlanButNotActive` | paid plan, not ACTIVE | expected after refund/chargeback; otherwise investigate |
| `overdueStillActive` | period lapsed, still ACTIVE | reconciliation will expire within 2 days |
| `activeWithNoProviderRef` | ACTIVE with null `planRef` | likely a manual grant; verify in `PlanEvent` |
| `planEventsLast24h` | transition volume | spike ⇒ possible replay or double-billing |
| `unresolvedWebhooks` | claimed, never resolved | **highest priority** — a real payment may not have activated the plan |

## 9. Manual acceptance (not automatable here)

These require a Razorpay test-mode mandate and a real browser:

- [ ] Pay in test mode → webhook fires → `User.plan` becomes PRO → Pro features unlock
- [ ] Navigate to the return URL **without** the webhook → **no** plan change
- [ ] Cancel at period end → stays ACTIVE until `planRenewsAt`, then reconciliation expires
- [ ] Admin grant with reason → `PlanEvent` has actor + reason, audit log written
- [ ] Admin grant with an empty reason → 400

## Unverified

Stated explicitly so nobody mistakes intent for proof:

1. **Live webhook round trip** — requires the Razorpay test-mode secret and a public URL;
   not run in this environment.
2. **Grace-window boundary** — `reconcile_subscriptions` with a 2-day grace was not
   exercised against a real lapsed subscription (no such row exists yet). Logic is
   reviewed; the boundary itself is untested end-to-end.
3. **Concurrent HTTP uploads** — atomicity was proven at the SQL layer, not through two
   simultaneous HTTP requests.
4. **Admin MFA path during a grant** — the admin panel's gate/MFA flow was not driven
   end-to-end for this change.
5. **Upstash rate limits** — exercised only under the in-memory fallback.
