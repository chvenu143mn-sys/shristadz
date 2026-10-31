# Notification Engine — Deployment & Enablement Runbook

**Applies to:** Plan 1 unified notification backend (2026-10-31)
**Prerequisite reading:** `docs/notifications/ARCHITECTURE.md`

---

## Status at time of writing

| Artifact | State |
|---|---|
| Six migrations (`202610310001`–`202610310006`) | **APPLIED to production 2026-10-31**, each re-verified live |
| Edge Function changes | **DEPLOYED 2026-10-31** (8 assets). Auth path probed live: 401/403/405 all originate in the handler |
| `src/lib` + route modules and their tests | 253 green in `src/lib/notifications/`, plus 22 in the edge-runtime harness |
| Web Push in production | Live and unaffected throughout |
| `expire_stale_*` sweeps | **Scheduled** on pg_cron — daily 05:10 / 05:20 UTC |
| FCM | Configured nowhere. No Firebase project exists. `fcm_enabled = 'false'`, 0 native devices. |
| Ten legacy permissive deny policies | **Fixed** by `202610310006` — all ten are now `RESTRICTIVE` |
| Discord `alert_webhook_url` | **Rotation still owed.** Never committed: both full history and the working tree scan clean |

---

### Apply the migrations

The six migrations below are **already applied to production** (2026-10-31) and
re-verified against live data in a rolled-back transaction during that apply.
The filenames are listed here only so a fresh environment can replay the
sequence in order (`202610310003` references the table created by `0002`).

```
supabase/migrations/202610310001_notification_domain_extend.sql
supabase/migrations/202610310002_device_registrations.sql
supabase/migrations/202610310003_delivery_ledger.sql
supabase/migrations/202610310004_provider_config.sql
supabase/migrations/202610310005_push_queue_lease.sql
supabase/migrations/202610310006_rls_restrictive_and_sweep_scheduling.sql   -- ten legacy deny policies -> restrictive
```

If you need a brand-new database, hand-apply them in the SQL editor in that
order (never ORM-style: unmodeled tables would be dropped). They are additive
and idempotent, so they are safe to re-run — re-applying `202610310002`/`03`
also upgrades each table's deny policy to the restrictive form in place.

### Validate before applying (new environments only)

The read-only dry-run applies the whole set in a transaction that is
**unconditionally rolled back**, then applies it a second time to prove idempotence:

```bash
node scripts/dry-run-migrations.mjs \
  supabase/migrations/202610310001_notification_domain_extend.sql \
  supabase/migrations/202610310002_device_registrations.sql \
  supabase/migrations/202610310003_delivery_ledger.sql \
  supabase/migrations/202610310004_provider_config.sql \
  supabase/migrations/202610310005_push_queue_lease.sql \
  supabase/migrations/202610310006_rls_restrictive_and_sweep_scheduling.sql
```

Requires `DATABASE_URL` (`pg` driver + `.env.local`). Exit 0 means the set
applies cleanly and twice.

---

### Deploy the Edge Function

This version is **already deployed** to production (2026-10-31). The deploy
block below exists for fresh environments or a rebuild.

```bash
supabase functions deploy send-push
```

### Behaviour change to be aware of (2026-10-31)

Deploying this version **activates two preference toggles that were previously inert**. This is the fix, but it is user-visible, so know it before you ship:

| Toggle in Settings → Notifications | Before | After |
|---|---|---|
| **Platform updates** (`platform_updates`) | ignored — `broadcast`/`SYSTEM` pushes were sent regardless | respected: turning it off stops broadcast pushes |
| **Security alerts** (`security_alerts`) | ignored for `ACCOUNT_UPDATE` (only `SECURITY` was mapped) | respected for account updates too |

Consequences to expect:

- A user who switched **Platform updates off** and then kept receiving broadcast pushes will **stop receiving them**. That is the intent, not a regression — but it will look like a change to them, and support should know.
- **No backfill is needed.** `platform_updates` and `security_alerts` both default to `true` (`COALESCE(col, true)` in `get_user_notification_preferences`), so users who never touched these toggles are unaffected.
- The change takes effect **only on deploy**. Until then the toggle remains inert in production.
- **It is now deployed**, so these two toggles are live as of 2026-10-31.

**Also in this deploy:** both new tables' RLS deny policies are declared `as restrictive`. This is a correctness fix with **no behaviour change today** — with RLS on and no other policy, permissive and restrictive forms both return zero rows. It matters prospectively: a `permissive ... using (false)` policy is OR'd away by any future permissive policy, so it would stop denying the moment owner-scoped reads are added. If you are applying these migrations to an environment that already has them, `202610310002`/`202610310003` each `drop policy if exists` before recreating, so re-applying updates the form in place.

The 10 pre-existing tables with `permissive` deny policies are **no longer permissive** — `202610310006` recreated all ten `as restrictive`. Proven by an in-transaction `SET ROLE anon` probe (rolled back): the old form plus a future permissive policy exposed a row to `anon`; the restrictive form exposed zero. Re-verify any time with:

```sql
select tablename, permissive, cmd from pg_policies
where schemaname = 'public'
  and tablename in ('interaction_events','watch_progress','waitlist','search_misses',
                    'landing_tests','referral_events','brand_pilots','brand_pilot_products',
                    'push_subscriptions','push_delivery_queue')
order by tablename;  -- every row must read RESTRICTIVE
```

The function bundles its own directory, so the new files must be present:

```
supabase/functions/send-push/
  index.ts
  urls.ts
  routes.ts
  types.ts
  delivery-states.ts
  timing-safe.ts
  providers/fcm.ts
  deno.json          # pre-existing (2026-09-11); pinned dependency versions
```

### Post-deploy verification (path is live)

**Auth-path smoke test (done 2026-10-31, no database writes needed).** Each of
these is answered by the handler's own guard, so a response from the gateway
(`verify_jwt`, which defaults on) cannot be mistaken for a response from the
function:

| Request | Expected | Handler line |
|---|---|---|
| `GET` the function URL | `405 Method not allowed` | `index.ts:40-42` |
| `POST` with no `Authorization` | `401 Missing authorization` | `index.ts:48-50` |
| `POST` with a bogus bearer | `403 Forbidden` | `index.ts:81-82` |

If all three return `401`, the request never reached the function (JWT
verification rejected it) — the function is not what answered.

**Still owed — the end-to-end leg** (items 1–5 below; item 4 in particular is
the only proof the apex/www fix works for a real user):

1. Trigger one real notification to your own account.
2. Confirm it appears in the in-app notification centre.
3. Confirm `push_delivery_queue` shows `sent`, not `failed` or stuck `pending`.
4. **Confirm the deep link opens the specific target**, not `/activity`. This is the apex/www defect; it is only truly fixed if a tap lands on the video or profile.
5. Confirm the function response contains no `fcmNotConfigured` surprise for a web-only user.

> A `deno.lock` may appear in `supabase/functions/send-push/` after a local `deno check`. It is a local build artifact — the other Edge Function in this repo has none, so it is not committed. A root-level `deno.lock` is likewise a local artifact and is now gitignored; neither the root nor `send-push/` has a `deno.json` that consumes one.

---

## Step 3 — Enabling native push (only when a Firebase project exists)

**Do not perform this step speculatively.** Until a native client exists, no device can register, so enabling FCM changes nothing except the health output.

### 3a. Create the Firebase project and service account

Create a service account with the Firebase Cloud Messaging API enabled, and download its JSON key. The key contains `project_id`, `client_email`, `private_key`.

### 3b. Set the secrets on the Edge Function

Set these as Supabase Edge Function secrets (`Deno.env`). **Not** in `app_setting`, **not** in the repo, **not** in a client bundle:

| Secret | Notes |
|---|---|
| `FCM_PROJECT_ID` | or supply everything via `FCM_SERVICE_ACCOUNT_JSON` |
| `FCM_CLIENT_EMAIL` | |
| `FCM_PRIVATE_KEY` | Literal `\n` sequences are handled by the adapter |

Alternatively set a single `FCM_SERVICE_ACCOUNT_JSON` with the raw JSON.

### 3c. Flip the non-secret switches

**Both are required.** Native dispatch happens only when the sender finds `fcm_enabled = 'true'` *and* valid credentials from 3b. Either one missing means no native send.

```sql
update public.app_setting set value = '<project-id>', updated_at = now() where key = 'fcm_project_id';
update public.app_setting set value = 'true',       updated_at = now() where key = 'fcm_enabled';
```

> `fcm_enabled` is read by the sender on **every invocation**, so it is a real kill switch: set it back to `'false'` to stop all native dispatch immediately, with no redeploy. It previously had no effect at all — worth knowing if you are reading an older revision of this runbook that implied otherwise.
>
> Turning it off does **not** unregister devices. Rows stay in `device_registrations`; deliveries that had a native-only audience settle as `fcm_disabled` rather than `no_subscriptions`, so the switch's effect is visible in the queue.

### 3d. Verify configuration

```sql
select public.notification_configuration_health();
```

Returns booleans only — never key material. `nativeFcm.credentialsLocation` is reported as `edge-function-secrets` because the private key cannot be observed from SQL; it is verified by the sender at call time.

### 3e. Device-level verification is still owed

Configuration being correct is not evidence that a human receives a notification. Complete this before claiming native push works:

1. Build the app with a development build (EAS) — **not Expo Go**, which cannot load React Native Firebase native modules.
2. Register a real device; confirm a row appears in `device_registrations`.
3. Send a test notification; confirm it is **visible on the device**.
4. Confirm `notification_deliveries` shows `ACCEPTED` for that device.
5. Confirm tapping it opens the correct in-app route.

> **FCM returning HTTP 200 proves only that FCM accepted the message.** It says nothing about display. Record the device-level result separately.

---

## Scheduling (operational as of 2026-10-31)

**Do not add a Vercel cron for notifications.** `vercel.json` reflects the Hobby
plan (each cron ≤ once/day) and `npm run verify:crons` enforces it in
pre-commit and CI.

The queue runs on **pg_cron** — both retry/retention and the two staleness
sweeps are live:

| Job | Schedule | Purpose |
|---|---|---|
| `process_push_queue` | `*/2 * * * *` | Retry pending deliveries |
| `cleanup_push_queue` | `14 * * * *` | Retention |
| `expire-stale-push-queue` | `20 5 * * *` | `expire_stale_push_queue()` — age-only reclaim of dead rows |
| `expire-stale-notifications` | `10 5 * * *` | `expire_stale_notification_deliveries()` |

---

## Validation gates (status)

### Dry-run behavioural scripts

These are the strongest gates in the set — each executes real function bodies
against Postgres inside a transaction that is **rolled back**. `pg` is **not** a
committed dependency (it was installed `--no-save` for this run); scripts need
the driver only in the working copy that runs them. Run all from the repo root:

```bash
node scripts/dry-run-migrations.mjs        # applies all six, then re-applies for idempotence
node scripts/dry-run-rls-behaviour.mjs
node scripts/dry-run-device-rpc.mjs
node scripts/dry-run-ledger-behaviour.mjs
node scripts/dry-run-provider-config.mjs
node scripts/dry-run-fanout-behaviour.mjs
```

| Script | 2026-10-31 live result |
|---|---|
| `dry-run-migrations.mjs` | **12/12 PASS** — each migration applied, then re-applied (idempotence), database unchanged. Exit 0. |
| `dry-run-rls-behaviour.mjs` | **8/8 PASS** — `anon`/`authenticated` denied SELECT and INSERT on both new tables by `RESTRICTIVE` deny policies. |
| `dry-run-device-rpc.mjs` | **19/19 PASS** — `revoke_all` is owner-scoped; `mark_device_registration_expired` blanks tokens while retaining token hashes; both RPCs denied to `authenticated`. |
| `dry-run-ledger-behaviour.mjs` | **25/25 PASS** — `ACCEPTED` is terminal (late acks refused); attempt count never exceeds 5; expiry sweep settles aged rows and spares young/exhausted ones. |
| `dry-run-provider-config.mjs` | **17/17 PASS** — health never leaks key material; age-only sweep settles both aged rows (2 settled, matching the intentional removal of the `attempts >= 5` clause); `coalesce(last_error,'expired')` preserves prior failures. |
| `dry-run-fanout-behaviour.mjs` | **15/15 PASS** — fan-out is user-scoped; `suppress` touches only the targeted states; triggers bump `updated_at`; rollback leaves zero probe rows. |

> All six scripts are syntax-clean and exit 0 against live data. Two assertions
> were corrected during this run: both encoded the pre-fix "migrations not applied"
> assumption (expecting a 100-hour-old row with 1 attempt to **survive** the sweep,
> and expecting the `notification_deliveries` table to be **absent** after rollback).
> Under the age-only semantics these now correctly fail; the scripts were updated
> to assert the right behaviour so they will catch a regression back to either bug.

### Test + static gates

- [x] `npx vitest run src/lib/notifications/` → **10 files / 253 tests green** (2026-10-31), **including `fcm-adapter.test.ts`** (20 tests: config, payload shape, the APNs header contract, RS256 signature verified against the public key) and **`sw-execution.test.ts`** (18 tests). This gate needs no Firebase project and no network — defects 21 and 22 were found by it, so do not let it be skipped as "native-only". Combined with the track route test it is **11 files / 262 tests**.
- [x] `npx vitest run --config tests/edge-runtime/vitest.config.ts` → **22 tests green**. Executes the real handler body with the remote specifiers stubbed.
- [x] `npx vitest run src/lib/notifications/push-endpoint-adversarial.test.ts` → 58 assertions green, part of the 253 above. This is the **SSRF allowlist**: the sender POSTs server-side to a user-supplied endpoint, so a regression here is a request-forgery primitive. 33 malformed destinations must be refused and 8 real services must still pass — both directions matter, because a control that blocks delivery is an outage.
- [x] `npx vitest run src/lib/notifications/timing-safe-auth.test.ts` → 20 assertions green, part of the 253 above. Pins the sender's **auth comparison**: the service-role key and the dispatch secret are compared constant-time, an empty configured secret **fails closed**, and the raw secret without the `Bearer` scheme never passes. A regression here re-opens a byte-by-byte oracle on the key that bypasses RLS.
- [x] `npm run typecheck` → exit 0
- [x] `npm run lint` → 0 errors
- [x] `npm test` → green (root + admin suites; the admin failures observed during apply were in concurrent rate-limit WIP)
- [x] `npm run verify:lib-fork` → 0 drifted
- [x] `npm run verify:css` / `verify:illustrations` → clean
- [x] Migrations applied in filename order (all six, 2026-10-31)
- [x] Edge Function deployed (2026-10-31)
- [x] Both `expire_stale_*` sweeps scheduled on pg_cron (05:10 / 05:20 daily)
- [x] `expire_stale_push_queue` reachability proven live (aged row → swept → `dead`)
- [x] All six dry-run behavioural scripts pass against production data (**96 real checks** total): migrations (12), device-rpc (19), ledger (25), provider-config (17), RLS (8), fanout (15)
- [ ] Native path: credentials set **and** `app_setting.fcm_enabled = 'true'` (both required; either alone sends nothing) — **blocked: no Firebase project exists**
- [ ] One real push verified end-to-end, **including the deep link target**
- [x] No secrets added to `app_setting`, the repo, or any bundle

## Security follow-ups

- **Rotate the production Discord alert webhook** (`alert_webhook_url`). Still
  owed. It was surfaced in tool output during reconnaissance and must be treated
  as compromised regardless of handling.
  - **Repository impact: none.** Verified on 2026-10-31 — `git log --all -S
    'discord.com/api/webhooks'` returns nothing across all history, and the
    working tree is clean too. The value only ever lived in the `app_setting`
    row and in the reconnaissance transcript, so rotation is a Discord-side
    action plus one `update public.app_setting set value = '…', updated_at =
    now() where key = 'alert_webhook_url';`. No history purge is required and no
    committed artifact needs rewriting.
