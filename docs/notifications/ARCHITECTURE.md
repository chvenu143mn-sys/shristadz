# Unified Notification Engine — Architecture

**Status:** server-side engine implemented; native client not built; migrations written but **not applied**
**Date:** 2026-10-31
**Scope:** Plan 1 of the unified notification platform (backend only)

---

## 1. What this is, and what it is not

A **single authoritative notification engine** with pluggable delivery providers. One `Notification` row fans out to every device a user has — browser subscriptions *and* native installs — and each device gets its own tracked delivery.

It is deliberately **not** per-platform silos. There is no "web notification system" and "mobile notification system" that happen to agree; there is one engine whose provider adapters differ.

**What is live today:** the PWA Web Push path, unchanged and working.
**What is written but dormant:** the native FCM path. It is inert without credentials.
**What does not exist:** a native client app. No device can register, because no client calls the registration RPC.

---

## 2. The pipeline

```
producer (app code)
    │  INSERT into "Notification"
    ▼
trigger: dispatch_push_on_notification()
    │
    ├── INSERT into push_delivery_queue   (per notification + user; status 'pending')
    └── net.http_post → Edge Function send-push   (immediate attempt)
                                    │
                          ┌─────────┴──────────┐
                          ▼                    ▼
                  Web Push provider      FCM provider
                  (LIVE)                 (DORMANT)
                          │                    │
                          └─────────┬──────────┘
                                    ▼
                        notification_events  (analytics: sent/shown/opened/clicked)
                        notification_deliveries  (per-device ledger — NEW)

pg_cron: process_push_queue()      every 2 min   → retries anything still pending
pg_cron: cleanup_push_queue()      hourly        → retention
```

### Delivery guarantees, stated honestly

- **At-least-once, not exactly-once.** The queue retries on failure and a redelivery after a partial failure is possible. Deduplication is applied at the *ledger* level (one row per notification per device, enforced by a unique index), and the queue carries an optional `dedupe_key`.
- **"Accepted" ≠ "delivered" ≠ "read".** Provider HTTP 200 means the provider accepted the message. It does **not** mean a human saw it. The three are separate events and separate columns:
  - `sent` — provider accepted (honest metric, currently 110 rows)
  - `shown` — the client displayed it (6 rows)
  - `clicked` — the user interacted (3 rows)
- **Provider acceptance is never reported as delivery.** No code, doc, or dashboard in this system equates the two.

---

## 3. Data model

### Existing, unchanged

| Table | Grain | Role |
|---|---|---|
| `Notification` | one per recipient | The canonical record. `type` is **`text`, not an enum**. |
| `push_delivery_queue` | one per notification + user | Delivery state machine, Web Push driver. |
| `push_subscriptions` | one per browser endpoint | Web Push endpoints (VAPID). |
| `notification_events` | one per event | Analytics. `channel` is `web`/`android`/`ios`. |
| `app_setting` | key/value | Config, including VAPID keys and the dispatch secret. |

### Added

| Table / column | Purpose |
|---|---|
| `device_registrations` (table) | Native FCM tokens — **separate from `push_subscriptions`** by design. |
| `notification_deliveries` (table) | Per-device delivery ledger. One row per notification per device. |
| `Notification.{actorId, route, expiresAt, dedupeKey, collapseKey, schemaVersion}` | Actor, pre-resolved deep link, TTL, dedupe/collapse, payload version. |
| `push_delivery_queue.{claimed_at, claim_token, lease_expires_at, dedupe_key}` | Lease columns for single-worker guarantees. |

### Why a separate ledger when a queue already exists

`push_delivery_queue` is **per (notification, user)** — one row per recipient. That was correct when a user had one or two browsers. It breaks down with multiple devices:

- One row cannot express "device A accepted, devices B and C failed with different errors."
- A single success would mask two failures, so retry logic would never fire for them.
- Per-device retry budgets are impossible.

The ledger is **narrower than the queue**, not a replacement for it. The queue stays the driver for Web Push; ledger rows are written alongside. **A ledger failure cannot stop a send** — every ledger call in the sender is try/caught, which is also what makes the engine work correctly *today*, before the migrations are applied.

---

## 4. Type and deep-link contract

### `Notification.type` is `text`, and live data is mixed-case

```
broadcast(45), legal(31), SECURITY(29), ACCOUNT_UPDATE(11), LIKE(10),
SUBSCRIPTION(5), FOLLOW(4), REPORT_UPDATE(3), COMMENT(2)
```

**76 of 140 live rows use two lowercase types.** Any registry that only matched canonical uppercase would silently drop the deep link for the majority of real notifications and fall back to `/activity`. `normalizeNotificationType()` therefore trims, uppercases, and maps the two known lowercase aliases:

| Raw | Canonical |
|---|---|
| `broadcast` | `BROADCAST` |
| `legal` | `POLICY_UPDATE` |

**Unknown types stay push-eligible.** A new producer shipping a new type must not have its pushes dropped merely because the registry lags. `pushEligible` is a coarse kill switch. The **preference gate** is applied independently by the sender, against the same table this registry declares — see the drift gate note below, because that second copy is where a real bug lived.

### The preference gate had drifted (fixed 2026-10-31)

The sender's type→preference mapping and priority table used to live **inline in `send-push/index.ts`**, where they could not be imported and therefore could not be drift-tested. They had diverged from this registry:

| Type | Preference key (registry) | Sender, before |
|---|---|---|
| `BROADCAST` | `platform_updates` | **absent** |
| `SYSTEM` | `platform_updates` | **absent** |
| `ACCOUNT_UPDATE` | `security_alerts` | **absent** |
| `REPLY` | `comments` | **absent** |

The user-visible consequence: Settings → Notifications renders a **"Platform updates"** toggle bound to `platform_updates`, and **no notification type mapped to that column**, so turning it off changed nothing. `broadcast` is the highest-volume type in production (45 of 140 rows), so the toggle was inert for the majority of real sends. The same gap made `ACCOUNT_UPDATE` ignore the "Security alerts" toggle.

Both tables now live in the importable mirror `supabase/functions/send-push/types.ts`, and `edge-mirror.test.ts` asserts **key-for-key and priority-for-priority parity with this registry**, in both directions — including that no edge key names an unregistered type. The sender also canonicalises before lookup (`normalizeType`), so the two lowercase live types resolve their preference instead of falling through.

> A mapping that exists in two places and is tested in neither is not a policy; it is a coincidence that happens to hold until someone edits one copy.

### Deep links are same-origin relative paths

Never an absolute cross-host URL. See the defect write-up in §7.

### Route matching is boundary-aware

Prefixes ending in `/` are boundary matches; those without are exact-or-slash matches:

| Route | Accepted | Why |
|---|---|---|
| `/video/abc` | yes | matches `/video/` |
| `/video-evil` | **no** | shares a string prefix but not a path segment |
| `/feed` | yes | exact |
| `/feedX` | **no** | not a segment boundary |
| `//evil.com/x` | no | protocol-relative — leaves the origin |
| `/video/../../etc` | no | traversal |

---

## 5. Delivery state machine

`notification_deliveries.state`:

```
PENDING ──claim──> PROCESSING ──ok───────> ACCEPTED
   ▲                   │
   │                   ├──retryable──> RETRY_PENDING ──> PENDING
   │                   ├──terminal───> FAILED
   │                   └──skip───────> SUPPRESSED
   └──lease expiry────────────────────┘  (crash recovery)

Any non-terminal state ──TTL exceeded──> EXPIRED
```

**Terminal states are terminal.** `ACCEPTED`, `FAILED`, `SUPPRESSED` and `EXPIRED` have **no outgoing transitions at all**; tests assert both the individual cases and the general invariant (every state in `TERMINAL_DELIVERY_STATES` must have zero outgoing edges). That invariant exists because this exact sentence was once false: `ACCEPTED` was listed as terminal while the transition table still gave it an edge to `EXPIRED`, contradicting both this prose and the SQL sweep — which filters to `PENDING/RETRY_PENDING/PROCESSING` and never touches an accepted row. Expiring an accepted delivery is meaningless anyway: the provider already took the message.

**And the SQL enforces it too, because for a while it did not.** `complete_notification_delivery()` originally carried only the claim-token check, so the final state depended on whichever ack arrived last. The reachable case is the concurrent dispatch described in Defect C: the INSERT trigger fires `net.http_post` immediately while `process_push_queue` selects the same still-pending row on its 2-minute cron, so two invocations can run for one notification — one records `ACCEPTED` (the provider took it), the other hits a transient blip and records `RETRY_PENDING`, overwriting the success. Note the honest boundary: a *sequential* retry after a clean success is **not** reachable, because the sender marks the queue row `sent` and the processor only selects `pending`. The function now filters on `state not in ('ACCEPTED','FAILED','SUPPRESSED','EXPIRED')` and returns `false` without writing. Found by executing the function against a real database, not by reading it; the DDL validator was green throughout and cannot see function logic.

**Lease recovery is the interesting case.** A worker claims a row with a `claim_token` and a lease. If the worker crashes, the row is stuck in `PROCESSING` forever — so `claim_notification_deliveries()` recovers abandoned leases *first*, returning them to the pool, before claiming anything new. This is tested both ways: `PROCESSING → RETRY_PENDING` is legal, and `ACCEPTED → PROCESSING` is not.

**Completion matches the claim token.** `complete_notification_delivery()` matches on `claim_token`, so one leased worker cannot overwrite another's claim. The non-leased sender path passes `null`, and the predicate is written `(p_claim_token is null or claim_token = p_claim_token)` — because `claim_token = NULL` evaluates to NULL and would match **nothing**, silently no-opping every ack. Note the consequence honestly: a `null` token **bypasses** the match entirely rather than satisfying it. That is deliberate (the Edge Function acks without claiming first), it is service_role-only, and no non-service caller can reach the function — so it is an internal convention, not a security boundary. `ACCEPTED → PROCESSING` is still refused by the state machine.

Backoff is exponential with full jitter, capped at one hour, 5 attempts — matching the existing queue's ceiling.

---

## 6. Provider adapters

| Provider | Status | Notes |
|---|---|---|
| Web Push (VAPID) | **LIVE** | Inline in `send-push/index.ts`. Unchanged behaviour. |
| FCM HTTP v1 | **DORMANT** | `providers/fcm.ts`. Inert without credentials. |

**Only these two.** Expo Push Service was considered and rejected: the native stack is Expo development builds with React Native Firebase, which talks to FCM directly. Routing through Expo's service would insert a third-party hop between the engine and FCM for no benefit, and would be a *second* push system — exactly what this design avoids.

### Dormant means silently inert

This is a hard requirement, not a nicety. If the FCM adapter threw on missing configuration, that throw would propagate into the notification path and **break Web Push for every user** — a strictly worse outcome than native push not working. So:

- `loadFcmConfig()` returns `null` when anything is missing; callers read that as "native push is off."
- `sendToDevice()` returns a `notConfigured` result and never throws.
- The sender wraps the whole FCM leg in try/catch anyway, as defence in depth.

The queue row is settled as `skipped` / `fcm_not_configured` rather than left pending forever.

### FCM specifics

- **HTTP v1 only.** The legacy server-key endpoint is retired by Google.
- **WebCrypto, not `firebase-admin`.** The Admin SDK depends on Node internals and gRPC that are unreliable in Deno, for what is a single RS256 signature. `crypto.subtle` does it directly. This also avoids a large dependency tree.
- **Access tokens are minted from a signed JWT and cached** in module scope with a 60-second safety window. Never a long-lived hardcoded token.
- **No `notification` block in the payload.** The native client renders from `data`, so the OS and the app can never both display the same message. Title and body travel inside `data`.
- **Priority is reserved.** `high` can wake a device from Doze, so only `SECURITY` and `ACCOUNT_UPDATE` use it. Everything social is `normal`.
- **`apns-priority` is always `"5"`, and `apns-push-type` is always `"background"`.** This is a contract, not tuning. Because the `notification` block is deliberately omitted, every payload is **data-only**, and both Apple and Google forbid priority 10 for such a push (Apple: “It is an error to use this priority for a push notification that contains only the `content-available` key.” FCM REST: “When sending payloads containing only data fields to iOS devices, only normal priority (`apns-priority: 5`) is allowed.”). Consequence worth stating plainly: **iOS does not permit a prompt `content-available` push**, so `high` cannot buy immediate delivery there. The high-priority intent is carried by `android.priority`, which is platform-independent and unrestricted. See defects K and L.
- **`apns-expiration`** is set from the notification's TTL, so a stale push expires instead of arriving days late.

> **Honesty note.** None of this has ever delivered a notification to a real device. There is no Firebase project, no service account, and no registered device. The adapter type-checks and is written to be inert. **Provider acceptance must not be equated with user-visible delivery**, and neither should be claimed until a device-level test is actually run.

---

## 7. Defects found and fixed

Defects A-H, J, K and L are defects in the shipped code or SQL. Defect M is a coverage gap that is now closed - the final navigation gate was covered only by a mirror, never executed. Defect N is a real defect in the sender's authentication. Defect I is recorded here too, but it was a defect in a **gate** rather than in the product - included because the same "does this check actually work?" question found it, and because leaving it out would overstate the value of the gate that found the others.

### Defect A — apex/www deep links (silent, user-visible)

Both `getnayi.com` and `www.getnayi.com` serve 200 with **no redirect** between them. But:

- the Edge Function hardcoded `BASE_URL = "https://www.getnayi.com"`, and
- `public/sw.js` validated deep links with `parsed.origin !== self.location.origin`.

A PWA installed on the **apex** domain therefore rejected every www-prefixed URL, discarded the target route, and opened `/activity`. A user tapping "someone liked your video" landed on the generic feed instead of the video. Silent, because the fallback is a valid page.

**Fix:** the sender emits **same-origin relative paths**, which resolve against whatever origin the app is on. `sw.js` compares hostnames with a leading `www.` normalised, and accepts http/https rather than assuming https.

### Defect B — `/notifications` does not exist, and `/pricing` was missing from the service worker

Route allowlists referenced `/notifications`. The app's notification centre is **`/alerts`** (verified on disk: `src/app/(main)/alerts/`). Corrected in all three lists.

Separately, `/pricing` was a legal registry route but absent from `public/sw.js`'s `ALLOWED_ROUTES`. The service worker is the **final** gate — it re-validates at push and click time and falls back to `/activity` when a route is not allowed — so a pricing notification would have silently opened the feed. Found by `sw-routes.test.ts` on its first run.

Both are the same failure class as Defect A: a valid fallback page masks a wrong destination, so nothing looks broken. This is why the third allowlist copy now has a drift gate.

### Defect C — double-processing risk in `push_delivery_queue`

The DB trigger inserts a queue row and fires `net.http_post` immediately, while `process_push_queue` (cron, every 2 min) also selects pending rows. Both can act on the same row, so a user can receive the same push twice.

**Status: columns and the widened CHECK are in place; the leasing behaviour is not yet adopted by either function.** This is deliberate — see "Rejected" in the plan. The additive columns exist so a follow-up can opt in without another schema change.

### Defect D — mirrored-logic drift

The Edge Function cannot import from `src/` (`tsconfig.json` excludes `supabase/functions`; Deno deploys only its own directory). The deep-link resolver and status classifier are therefore mirrored copies.

**Control:** `src/lib/notifications/edge-mirror.test.ts` runs one fixture table through both implementations. It caught a genuine divergence on its **first run** — status `0` (network failure, never reached the provider) was classified `retryable` in the mirror and terminal in the app copy. The canonical module was corrected.

### Defect E — the SQL did not enforce the state machine it documented

`complete_notification_delivery()` had a claim-token check but **no guard on the row's current state**, so a terminal delivery could be overwritten by any later ack. The state of a delivery depended on whichever acknowledgement arrived last.

This was reachable on the live path, not theoretical, but only via the concurrency already documented as Defect C. The sender never leases, so it always acks with a `null` token down the non-leased branch; the INSERT trigger dispatches immediately and the cron processor also picks up the same still-pending row, so two invocations can run for one notification. One gets a 201 and records `ACCEPTED`; the other hits a transient blip and records `RETRY_PENDING` — overwriting a delivery that genuinely reached the provider, destroying the record of it, and re-sending it under any future worker. A *sequential* retry after a clean success is not reachable: the sender marks the queue row `sent` and the processor selects only `pending`.

**Found:** by executing the function against a real database — drive a row to `ACCEPTED`, then ack `RETRY_PENDING` and watch the state move. Reading the code is not enough here; the DDL validator proves migrations *apply*, never what they *do*, and it was green throughout.

**Control:** the function now filters on `state not in ('ACCEPTED','FAILED','SUPPRESSED','EXPIRED')` and returns `false` without writing. Six assertions in `scripts/dry-run-ledger-behaviour.mjs` cover it; removing the guard fails four of them and names the exact overwrite.

### Defect F — the "deny" RLS policies denied nothing

Both new tables shipped a policy named `..._deny_api` declaring `using (false) with check (false)`. It was written as **`as permissive`** — and Postgres ORs permissive policies together. `false OR true` is `true`, so the moment any permissive policy is added to either table, the deny policy stops denying completely.

**Measured, not reasoned:** with the shipped form, adding a permissive `using (true)` policy made every seeded row visible to `anon` (`visible=1`). Reformulating the same policy as **`as restrictive`** — restrictive policies are AND-ed in, so `false AND true` is `false` — kept it at `visible=0`.

**Why it was invisible:** with RLS enabled and *no other* policy on the table, both forms return 0 rows. Every row-count check passed identically, so a green suite could not distinguish a working deny policy from a decorative one. The only protection today is Postgres's default-deny when RLS is on with no permissive policy — the written policy was contributing nothing.

**Control:** both policies are now `as restrictive`, and `scripts/dry-run-rls-behaviour.mjs` asserts the *form* directly from `pg_policy.polpermissive`, not just the row counts. Reverting to `permissive` fails that assertion while all seven row-count checks still pass — the regression the row counts alone cannot catch.

**Pre-existing, not introduced here.** The same weakness exists on **10 live production tables** (`interaction_events`, `watch_progress`, `waitlist`, `search_misses`, `landing_tests`, `referral_events`, `brand_pilots`, `brand_pilot_products`, `push_subscriptions`, `push_delivery_queue`), all of which carry a single `permissive` `deny_*` policy. They are protected today by the same default-deny accident. (`creator_earnings` has the same policy in `202608230002_catalog_earnings_growth.sql` but the table is not present in production, so it is not counted.) This work does not change them — they are outside the slice and each would need its own review — but it is recorded as a follow-up rather than left implicit.

### Defect G — `digest()` was unreachable, so device registration could never have worked

`upsert_device_registration` and `revoke_device_registration` call `encode(digest(p_token, 'sha256'), 'hex')`. `digest()` is part of pgcrypto and lives in the **`extensions`** schema; `encode()` is in `pg_catalog` and `gen_random_uuid()` exists in both. Both functions declared `set search_path to 'public'`, which resolves `encode` and `gen_random_uuid` but **not `digest`**.

**Measured:** calling either RPC as `authenticated` raises `42883: function digest(text, unknown) does not exist`. Adding `'extensions'` to the search path fixes it.

**Why nothing caught it.** This is the clearest instance of the class the test plan calls *"the unexecuted function body"*. The DDL dry-run applies the migration successfully and reports no error, because **creating** a function does not **run** it — a syntax-valid body with an unresolvable dependency is created happily and fails only when first invoked. No unit test in this repo calls these RPCs. The consequence is not subtle: registration is the first thing every native client does, so the entire native path would have been dead on arrival, and it would have surfaced only on a real device with real credentials.

**Control:** `scripts/dry-run-device-rpc.mjs` calls the RPCs as `authenticated` against a real database. Reverting the search path reproduces the `42883` failure and takes 7 of its 12 checks down.

### Defect H — every revocation violated its own CHECK constraint

The table's `device_registrations_token_len` CHECK required `char_length(token) between 16 and 4096`. All three revocation paths — `revoke_device_registration`, `revoke_all_device_registrations`, `mark_device_registration_expired` — deliberately blank the raw token with `token = ''`, and the column comment documents that as the intent.

**Measured:** calling either revoke RPC raises `23514: new row for relation "device_registrations" violates check constraint "device_registrations_token_len"`. **Revocation never worked.** Sign-out and account-switch, the two paths these functions exist for, would raise; and a device whose token FCM reported as permanently gone would keep its row `active` and keep being pushed to.

The constraint and the documented behaviour contradicted each other, and — like Defect G — only invoking the function could reveal it: both the CHECK and the `update` statement are individually valid.

**Control:** the CHECK now permits the empty string (`token = '' or char_length(token) between 16 and 4096`), which is safe because a blanked token is never sent: the provider read (`get_user_device_registrations`) filters to `revoked_at is null and status = 'active'`, and the sender independently drops empty tokens. The constraint is re-asserted with `drop constraint` / `add constraint` so a database that already carries the strict version converges on re-apply — the inline definition inside `create table if not exists` only takes effect on a fresh create. Reverting the fix fails two checks in `scripts/dry-run-device-rpc.mjs`, naming the constraint.

### Defect I (found in a gate, not in the product) - a trigger test that could never pass

The first version of `dry-run-fanout-behaviour.mjs` asserted that both
`touch_*_updated_at` triggers fired, by comparing `updated_at` before and after an
`UPDATE`. It reported both triggers broken. They were correct.

`now()` is **transaction-constant** in Postgres: it equals `transaction_timestamp()`
and does not advance across `pg_sleep` within a transaction (verified directly).
Because the validator runs entirely inside one rolled-back transaction, the
trigger's `updated_at = now()` wrote back the same value the row already held, so
the two readings were always identical.

**Why this is recorded as a defect rather than a footnote.** It is a gate whose
failure condition is unreachable, which is worse than having no gate at all: the
natural response to a permanently failing assertion is to delete it, which would
have lost real coverage of both triggers *and* left a false accusation against
correct code in the record. It is the same class as Defect "fixture-only drift
gate" in the test plan - a test that cannot fail proves nothing, however good its
name looks.

**Control:** the assertion now parks `updated_at` in the past and checks that the
trigger pulls it forward to the transaction clock - something that can only happen
if the trigger actually fired. The fan-out logic itself was **verified correct** by
this script, not corrected by it.

### Defect J - the queue's maximum-age ceiling is unreachable

`expire_stale_push_queue` was written to settle queue rows that have been retried
past their usefulness. Its predicate requires **both** of:

    status in ('pending', 'processing')
    and attempts >= 5
    and created_at < now() - make_interval(hours => 72)

Nothing can produce such a row:

- `process_push_queue` increments `attempts` on every pass and sets
  `status = 'failed'` the moment `attempts + 1 >= 5`. A row therefore leaves the
  `pending` state at attempt 5, before it can ever be 72 hours old.
- The Edge Function's retry branch writes `status = 'pending'` **without
  incrementing `attempts`**, and it is scoped `.eq('status','pending')`. It can
  make a row *older* while pending, but never more attempted.
- Every other exit sets `sent`, `skipped`, or `dead`.

The live queue confirms it: only `sent` and `skipped` rows exist, and none has
ever reached `attempts >= 5`.

**Consequence.** The sweep is dead code, so the spec's "maximum notification age"
ceiling is **not implemented on the queue side**. A row that somehow remained
`pending` would be retried indefinitely, because `process_push_queue` has no age
predicate of its own. The ledger's equivalent,
`expire_stale_notification_deliveries`, is **age-only** and *is* reachable - so
the two sweeps did not actually mirror each other, despite the migration header
asserting that they do.

**What is not wrong.** The function itself is correct and is mutation-tested: two
mutations (dropping `attempts >= 5`, dropping the age predicate) each make the
gate fail, naming the right boundary. What was wrong was the *claim* that it
closes the ceiling.

**Disposition:** recorded as a follow-up rather than patched here, because making
it reachable means changing `process_push_queue`'s attempt policy - a behaviour
change to the one live delivery path, which this work deliberately does not touch.

### Defect K — `apns-priority: 10` on a data-only payload

The adapter set `apns-priority` to `"10"` whenever `priority === "high"`. But
the payload is data-only by design — the top-level `notification` block is
deliberately omitted so the OS and the client cannot both display the same
message, and the `aps` dictionary carries nothing but `content-available`. Both
platform vendors forbid priority 10 in that case:

> **Apple:** “`10` — Notifications with this priority must trigger an alert, sound,
> or badge on the target device. **It is an error to use this priority for a push
> notification that contains only the `content-available` key.**”

> **FCM REST:** “When sending payloads containing only data fields to iOS devices,
> only normal priority (`"apns-priority": "5"`) is allowed.”

**Blast radius.** `TYPE_PRIORITY` marks exactly two types `high`: `SECURITY` and
`ACCOUNT_UPDATE`. So the two most security-critical notification types in the
product were precisely the ones iOS would have rejected with `BadPriority`. This
is the worst possible place for the defect to land, and it was dormant — no
Firebase project exists — which is why it survived review and `deno check`.

**Why nothing caught it.** A wrong **value** is not a wrong **structure**: the
payload type-checks, the JSON is well-formed, and every drift gate imports only
`routes.ts` / `urls.ts` / `delivery-states.ts` / `types.ts` — not this module.
It was found by executing the adapter offline and asserting the header contract.

**Fix:** `apns-priority` is now unconditionally `"5"`, and the high-priority
intent is expressed through `android.priority` instead, which has no such
restriction. Pinned by three assertions; all three fail if the old behaviour is
restored. Note the honest consequence: iOS cannot deliver a *prompt*
`content-available` push, so `high` buys nothing there — the OS decides when to
wake the app.

### Defect L — `apns-push-type` was never sent

Same module, same class, found in the same run. `apns-push-type` is required on
watchOS 6+ (Apple rejects with `MissingPushType`) and “strongly recommended”
elsewhere, and it must **agree with the payload**. A `content-available` push
carrying no alert is a `background` push.

**Consequence.** A second, independent reason iOS delivery would have failed the
moment native push was switched on. Two separate rejections waiting behind one
configuration change.

**Fix:** `apns-push-type: "background"`, pinned by one assertion that fails on
removal. Both K and L are pinned by `fcm-adapter.test.ts`, which runs in
`npm test` with no Firebase project and no network access; the pin itself was
mutation-tested, with the file restored byte-identical after each mutation.

### Defect M — the final navigation gate was never executed

`public/sw.js` `isAllowedUrl()` is the **last** word on where a notification
navigates: the service worker re-validates the URL at both push and click time
and falls back to `/activity` for anything it does not allow. Defect A's
apex/www fix lives *inside this function*.

It nonetheless had never been executed. `sw-routes.test.ts` is explicit about
its own limits — it parses the `ALLOWED_ROUTES` array out of the source text and
**mirrors** the matching rule in a local helper. So the array was covered; the
function was not. The host comparison, the protocol check, the protocol-relative
resolution and the `try`/`catch` were all unexecuted.

**Why this is a blind spot rather than a live defect.** The mirrored helper was
faithful, so nothing was broken today. But the failure mode of this function is a
silent mis-navigation to a *valid* page, and the one fix in this work with the
clearest user-visible impact was the one resting on a copy rather than the real
code. A mirror cannot fail when the original changes — which is the same
structural weakness as Defect D, one layer further out.

**Fix:** `sw-execution.test.ts` evaluates the real script. `sw.js` is a classic
script, so it cannot be imported, but it can be run: the source is wrapped
verbatim in `new Function("self", ...)` with a stub `self`, whose
`addEventListener` is a no-op, and the real `isAllowedUrl` is returned. 18
assertions, spanning apex↔www in both directions, five lookalike hosts, the
protocol check, the `/`-is-exact boundary, and agreement between the executing
array and the text-parsed one. Five mutations, all caught (`sw.js` restored
byte-identical each time), including reverting the apex/www fix and turning `/`
into a prefix match.

**A second, smaller finding, in the new test itself.** The mutation run printed a
diagnostic showing `new URL()` already lowercases the hostname, so a `sw.js`
`.toLowerCase()` is defensive rather than load-bearing — and one new assertion,
titled “normalises case”, was passing for a reason that had nothing to do with
`sw.js`. Retitled to assert the navigable outcome and annotated accordingly. Same
class as defects 4 and 12: a check named after a mechanism it does not exercise.

### Defect N — the sender compared its secrets with a short-circuiting operator

`send-push/index.ts` authorises callers against two secrets:

1. the project **service-role key**, and
2. the rotating **dispatch secret** in `app_setting`, sent by the DB trigger and
   the queue processor.

Both were compared with `===`.

`===` on strings short-circuits at the first differing byte, so the time taken to
reject a guess is proportional to the length of the correct prefix. That turns
"is this the service-role key?" into a byte-by-byte oracle: a caller who can
reach the function and measure responses can in principle recover the secret one
character at a time rather than searching the whole space. The service-role key
bypasses RLS entirely, and the function is reachable by any HTTP client, so this
is the highest-value secret in the surface.

**It was a deviation from the repository's own convention.** A constant-time
compare already exists in roughly ten places: `bunny-cleanup/index.ts` (a sibling
Edge Function), `apps/admin/src/proxy.ts`, `apps/admin/src/lib/supabase/actions.ts`,
the `src/app/api` MFA-ticket and webhook routes, and `totp.ts`. Several carry
comments naming the risk explicitly — *“so the secret cannot be probed byte by
byte”*. `send-push` was the outlier, and the most valuable target among them.

**Why it survived review.** That is the instructive part. The surrounding code is
otherwise careful, so a reader had no reason to expect a missing protection that
they would have recognised instantly elsewhere. Consistency is what made the gap
invisible — the same dynamic as Defect D, in the opposite direction: there, one
rule was written twice; here, a rule written many times was omitted once.

**Fix:** the comparison is extracted into `timing-safe.ts` and both call sites
route through `isAuthorizedBearer()`. Behaviour for legitimate callers is
**identical** — the outer `startsWith("Bearer ")` guard means the compared value
was always `"Bearer " + token` — so this changes the mechanism, not the contract.
The helper rejects an **empty** configured secret, so an unconfigured deployment
fails closed rather than accepting `Bearer `. It also makes a previously
unexecutable path testable: `index.ts` cannot be imported (`serve()` plus
module-scope `Deno.env`), so the auth path had no gate at all.

**What the gate does and does not prove.** It cannot measure timing — a
timing-side-channel assertion is flaky and would not be trustworthy in CI. It
pins the *structural* properties instead: the accumulation loop runs the full
length, no early return depends on a matching prefix, and the helper contains no
`===` on its arguments. Five mutations, all caught (reverting to `===`,
early-return-on-mismatch, dropping the empty-secret guard, accepting the raw
secret, weakening the length check).

**Residual, stated plainly:** constant-time comparison narrows the channel, it does
not eliminate the observable difference between a valid and an invalid secret — a
403 and a subsequent send are trivially distinguishable. It removes the ability to
learn the secret *incrementally*, which is the property that matters.

---

## 8. Slice boundaries and why

The engine touches production Web Push, which currently has 0 pending and 0 failed queue rows. Everything is therefore sequenced so that **no change can break the working path**:

1. **Migrations are additive only.** New tables, new nullable columns, and a *widened* CHECK. No existing function body is modified. Verified by a read-only dry-run that applies the whole set twice inside a transaction that is unconditionally rolled back.
2. **Ledger writes are best-effort.** They are try/caught, so the engine behaves correctly before the migrations are applied.
3. **The FCM leg cannot throw into the notification path.**
4. **The Web Push send loop stays inline** in `index.ts` rather than being extracted into a provider module. Extracting it would churn the one path that works, for zero behavioural gain.

Point 1 is the load-bearing one: because nothing is dropped or narrowed, the migrations can be applied at any time — including during a quiet period — without a coordinated deploy.

---

## 9. Deferred, with reasons

| Item | Why not now |
|---|---|
| Native client (device registration producers) | No Expo/React Native project exists. `apps/` contains only `admin` and `design-lab`. |
| FCM/APNs real-device verification | No Firebase project, no Apple Developer configuration, no service account. No device exists to test with. |
| Admin notification console | Plan 2/3. `notification_configuration_health()` is the server-side hook it will read. |
| Campaigns / scheduled sends | Plan 2/3. |
| Leased claiming in the sender | The RPCs exist and are dry-run validated, but no worker calls the lease path yet. Additive columns are unused until one does. |
| Scheduling the expiry sweeps | `expire_stale_notification_deliveries()` and `expire_stale_push_queue()` exist. Wiring them to pg_cron needs a plan-aware cron review — Vercel crons are Hobby-tier and `npm run verify:crons` enforces it. |
| Native `shown`/`clicked` events | Requires a native client to emit them. |
| Native-only operation (no Web Push) | **The sender requires VAPID keys unconditionally** and 500s without them, *before* the native leg is reached. So the native path cannot run without Web Push configured — they are not independent providers at the HTTP-entry level even though they are independent at the data level. Fine for Phase 1 (Web Push is live and the PWA is the only client). Changing it means reordering the VAPID check to be Web-Push-specific, which is a change to the one production path and was deliberately not made here. |
| Landing-page event types | Pre-existing gap (BUG-011), unrelated to this work: the `landing_view`/`waitlist_started`/`weekly_click` producers were removed because the GUID validator and RPC allowlist dropped them. |

---

## 10. Operational notes

- **No Vercel cron for notifications.** `process_push_queue` and `cleanup_push_queue` run via **pg_cron** (`*/2 * * * *` and `14 * * * *`). Adding a Vercel cron would violate `npm run verify:crons` on the Hobby plan.
- **Enabling native push requires two independent things**, and the sender checks both:
  1. **Credentials** — the FCM service-account secrets on the Edge Function (`FCM_SERVICE_ACCOUNT_JSON`, or the three discrete `FCM_*` values). Without them `loadFcmConfig()` returns null and the native leg is skipped.
  2. **The stored switch** — `app_setting.fcm_enabled = 'true'`. Read on every invocation, so it turns the native path off and back on **without a redeploy**.

  > Both are required, and they fail closed. Previously only the credentials were consulted — `fcm_enabled` was read *solely* by `notification_configuration_health()`, which reports it but cannot enforce it. The documented "flip the switch to disable native push" therefore did nothing: the only working lever was deleting the secrets. That is the same defect class as the preference-map drift above — **a stored value the UI/docs promise to honour that no code path reads.**
  >
  > A user with registered devices and the switch off now settles as `fcm_disabled` rather than `no_subscriptions`, so the switch's effect is visible in the queue instead of looking like an absent device.
- **`notification_configuration_health()`** reports which providers are configured — booleans only, never key material. Safe for an authenticated admin surface.
- **One `sent` event per channel per notification**, not one per device. Emitting per device would multiply the analytics metric by device count for no extra truth; per-device detail belongs in the ledger.
