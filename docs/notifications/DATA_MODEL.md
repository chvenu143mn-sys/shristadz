# Notification Engine — Data Model

**Date:** 2026-10-31 (re-verified 2026-11-14) · **Migrations:** `202610310001`–`202610310006` **applied / live** (plus `202611010002` quiet hours, `202611081003` engagement-touch RPC, `202611130002` status-CHECK narrowing, `202611140003`–`006` remediation). This document is a current-state schema reference, not a plan.

---

## Purpose

The data layer behind the unified notification engine: one canonical
`Notification` row, a per-user delivery driver (`push_delivery_queue`), and a
per-device delivery ledger (`notification_deliveries`). See
`docs/notifications/ARCHITECTURE.md` for the pipeline and
`RETRY_AND_RECOVERY.md` for state/transition semantics.

## Entity relationships

```
User (id: text)
 ├── push_subscriptions        (browser Web Push endpoints, VAPID keys)
 │     └── notification_deliveries   kind='WEB_PUSH'
 ├── device_registrations       (native FCM tokens)          [NEW]
 │     └── notification_deliveries   kind='FCM'              [NEW]
 ├── Notification               (canonical record; type is text)
 │     ├── push_delivery_queue  (per notification + user — delivery driver)
 │     ├── notification_deliveries (per notification + device)  [NEW]
 │     └── notification_events  (sent/shown/opened/clicked)
 └── user_notification_preferences  (per-type opt-outs; read via RPC)
```

**Grain matters:** the queue is per **user**; the ledger is per **device**. They are complementary, not duplicates.

---

## Table: `Notification` (existing + additive columns)

| Column | Type | Notes |
|---|---|---|
| `id` | text | PK |
| `userId` | text | recipient |
| `type` | text | **not a free-text enum**, but constrained by the live `Notification_type_check` CHECK (last widened 2026-09-28: includes `SUBSCRIPTION/REPORT_UPDATE/MODERATION/ACCOUNT_UPDATE` and lowercase `broadcast/legal`). Adding a canonical type requires widening this CHECK. Mixed-case in live data — see below |
| `title`, `body` | text | |
| `isRead` | boolean | |
| `createdAt` | timestamp with time zone | |
| `data` | jsonb | deep-link inputs (`videoId`, `actorUsername`, …) |
| `actorId` | text | **NEW** — who caused it; null for system rows |
| `route` | text | **NEW** — pre-resolved deep link; null ⇒ derive from type+data |
| `expiresAt` | timestamptz | **NEW** — after this, not worth pushing |
| `dedupeKey` | text | **NEW** — collapses equivalent events |
| `collapseKey` | text | **NEW** — provider collapse/group id |
| `schemaVersion` | integer | **NEW** — default 1 |

> **camelCase columns are quoted.** Every reference needs `"actorId"`, not `actorId`, including inside index predicates and function bodies. Unquoted `actorId` folds to lowercase and will not resolve.

### Live `type` distribution (do not assume canonical casing)

`broadcast` 16 · `legal` 138 · `SECURITY` 26 · `ACCOUNT_UPDATE` 17 · `LIKE` 10 · `SUBSCRIPTION` 8 · `FOLLOW` 4 · `REPORT_UPDATE` 3 · `COMMENT` 2 *(live census 2026-11-14)*

The registry maps the lowercase live types (`broadcast`→`BROADCAST`, `legal`→`POLICY_UPDATE`); without that mapping most real notifications would fall back to `/activity`.

### New indexes

| Index | Purpose |
|---|---|
| `idx_notification_expires_at` | expiry sweeps (partial: `expiresAt is not null`) |
| `idx_notification_dedupe` | dedupe lookups — **composite** on `("userId", "dedupeKey")` where `dedupeKey is not null` |
| `idx_notification_expired_unread` | expiry sweep over unread rows only |

Existing `Notification_userId_createdAt_idx` and `idx_notification_unread` are untouched, so the feed read path is unchanged.

---

## Table: `device_registrations` (NEW)

One row per **user + token**. Distinct from `push_subscriptions` — a browser endpoint and an FCM token are different things with different lifecycles, and conflating them would break both.

| Column | Type | Notes |
|---|---|---|
| `id` | uuid | PK |
| `user_id` | text | FK → `User(id)` ON DELETE CASCADE |
| `platform` | text | `ANDROID` \| `IOS` |
| `provider` | text | `fcm` |
| `token` | text | **raw FCM token — server-only** |
| `token_hash` | text | SHA-256 hex — the uniqueness key and the safe log identifier |
| `installation_id`, `app_version`, `os_version`, `device_name`, `locale`, `time_zone` | text | metadata |
| `permission_state` | text | `unknown`/`granted`/`denied`/`provisional`/`not_determined` |
| `status` | text | `active`/`revoked` (CHECK narrowed in `202611130002`; the old `inactive` value was mapped to `revoked` — nothing ever wrote it) |
| `last_token_refresh_at`, `last_seen_at`, `last_provider_ok_at` | timestamptz | |
| `last_provider_error` | text | sanitised |
| `revoked_at` | timestamptz | |
| `created_at`, `updated_at` | timestamptz | |

**Why `token_hash` exists:** the raw token is a capability. Keying uniqueness on a hash means indexes, admin views and logs never need to carry the secret. `upsert_device_registration` computes it; revocation blanks `token`. Re-registration of a rotated token creates a new row (new hash); the old row stays `active` until revoked — a ghost-device cleanup path is a documented follow-up.

### Constraints and indexes

| Object | Definition |
|---|---|
| `device_registrations_platform_check` | `platform in ('ANDROID','IOS')` |
| `device_registrations_provider_check` | `provider in ('fcm')` — widen here before adding APNs |
| `device_registrations_status_check` | `status in ('active','revoked')` |
| `device_registrations_permission_check` | `permission_state in ('unknown','granted','denied','provisional','not_determined')` |
| `device_registrations_token_len` | `token = '' or char_length(token) between 16 and 4096` — **empty is legal** because every revoke path blanks the raw token; the stricter non-empty form broke all revocations (logout/account-switch) until fixed |
| `idx_device_registrations_user_token` | **unique** on `(user_id, token_hash)` — re-registration refreshes, never duplicates |
| `idx_device_registrations_active` | `(user_id, platform)` where active and not revoked |
| `idx_device_registrations_token_hash` | token lookup without exposing the token |

### RPCs

| Function | Granted to | Notes |
|---|---|---|
| `upsert_device_registration(...)` | `authenticated` | user derived from `auth.uid()`; **never** a client-supplied id |
| `revoke_device_registration(token)` | `authenticated` | own device only; blanks the token |
| `revoke_all_device_registrations()` | `authenticated` | logout / account switch |
| `get_user_device_registrations(user_id)` | `service_role` | sender-only |
| `mark_device_registration_expired(token_hash)` | `service_role` | on provider 404/410 |

RLS is enabled with a **deny-all** policy for `anon`/`authenticated`; all access is via `SECURITY DEFINER` functions or the service role.

---

## Table: `notification_deliveries` (NEW)

One row per **notification per device**. This is the ledger.

| Column | Type | Notes |
|---|---|---|
| `id` | uuid | PK |
| `notification_id` | text | |
| `user_id` | text | |
| `kind` | text | `WEB_PUSH` \| `FCM` |
| `subscription_id` | uuid | FK → `push_subscriptions`, for `WEB_PUSH` |
| `registration_id` | uuid | FK → `device_registrations`, for `FCM` |
| `provider` | text | `web-push` \| `fcm` |
| `state` | text | see the state machine |
| `attempts` | integer | default 0 |
| `claim_token` | uuid | worker lease token |
| `claimed_at`, `lease_expires_at` | timestamptz | |
| `next_attempt_at` | timestamptz | default `now()` |
| `provider_status` | integer | HTTP status, when received |
| `provider_message_id` | text | |
| `last_error` | text | **sanitised** — never a raw token or endpoint |
| `accepted_at`, `opened_at`, `clicked_at` | timestamptz | |
| `final_failure_reason` | text | |
| `idempotency_key` | text | **unique** — `<notification>:<kind>:<device-id>` |
| `created_at`, `updated_at` | timestamptz | |

### Constraints

| Constraint | Purpose |
|---|---|
| `notification_deliveries_target_check` | exactly one of `subscription_id` / `registration_id`, matching `kind` |
| `notification_deliveries_state_check` | the seven legal states |
| `notification_deliveries_kind_check` | `WEB_PUSH` \| `FCM` |
| `idx_notification_deliveries_idem` | **unique** on `idempotency_key` — makes fan-out idempotent |

> **Migration ordering matters for the FCM fan-out.** `ensure_notification_deliveries` (in `202610310003`) reads the `fcm_enabled` key seeded by `202610310004`, so apply the files in filename order. Before 0004 runs the `exists` check finds no row and produces no FCM ledger rows — the same fail-closed behaviour the sender has. This is a deliberate coupling: the ledger and the sender must agree on whether native delivery is on.

The `target_check` is the structural guard: a ledger row can never claim to be an FCM delivery while pointing at a browser subscription.

### RPCs (all `service_role`)

| Function | Purpose |
|---|---|
| `ensure_notification_deliveries(notification_id, user_id)` | idempotent fan-out; `ON CONFLICT (idempotency_key) DO NOTHING`. The FCM leg is gated on `app_setting.fcm_enabled = 'true'`, so a switched-off native path creates no phantom PENDING rows. |
| `claim_notification_deliveries(batch, lease_seconds)` | `FOR UPDATE SKIP LOCKED`; recovers expired leases **first** |
| `complete_notification_delivery(id, claim_token, state, …)` | requires the claim token; `(p_claim_token is null or claim_token = p_claim_token)` |
| `suppress_notification_deliveries(notification_id, reason)` | mark open rows `SUPPRESSED` |
| `expire_stale_notification_deliveries(max_age_hours)` | sweep to `EXPIRED` |
| `notification_delivery_stats(hours)` | JSONB counts by state for the admin console |

> The `NULL`-safe claim-token predicate is load-bearing. `claim_token = NULL` evaluates to `NULL` — neither true nor false — so the naive form matches **nothing** and every non-leased ack silently becomes a no-op.

---

## Table: `push_delivery_queue` (existing + additive)

| Column | Type | Notes |
|---|---|---|
| `claimed_at`, `lease_expires_at` | timestamptz | **NEW** |
| `claim_token` | uuid | **NEW** |
| `dedupe_key` | text | **NEW** — partial unique index |

The status CHECK is **widened** to add `processing`. Widening cannot invalidate existing rows, and only `sent`/`skipped` have ever been written.

> **The new columns are not yet used by any function.** `dispatch_push_on_notification` and `process_push_queue` are unmodified, so a double-processing window still exists. This is deliberate: changing the working delivery path in the same change that adds a ledger would make a failure ambiguous. The columns exist so a follow-up can opt in without another schema change.

---

## Table: `app_setting` (new keys only — no secrets)

| Key | Value | Notes |
|---|---|---|
| `fcm_enabled` | `'false'` | non-secret feature switch — **read by the sender on every invocation**; native dispatch is skipped unless this is exactly `'true'` |
| `fcm_project_id` | `''` | non-secret project identifier; informational (the sender uses the project id from the JSON credential blob it actually sends with) |

The FCM **service-account private key lives in Edge Function secrets**, never here.

`notification_configuration_health()` returns booleans only and reports `credentialsLocation: 'edge-function-secrets'` for the private key, because SQL cannot observe Edge Function env.

---

## Type/state reference (single source of truth)

| Concept | Canonical module | Edge mirror | Drift gate |
|---|---|---|---|
| Notification types | `src/lib/notifications/types.ts` | `send-push/types.ts` (preferences + priority) | `edge-mirror.test.ts` |
| Deep-link routes | `src/lib/notifications/routes.ts` | `send-push/routes.ts` | `edge-mirror.test.ts` |
| Delivery states | `src/lib/notifications/delivery-states.ts` | `send-push/delivery-states.ts` | `edge-mirror.test.ts` |
| Push endpoint allowlist | `src/lib/notifications/push-endpoint.ts` | **not mirrored** (no drift surface) | direct unit tests |

The endpoint allowlist is deliberately **not** duplicated into the Edge Function: validation happens at **write time** in the subscribe route (`validatePushEndpoint`), and the stored endpoints are trusted — the sender POSTs to each stored `sub.endpoint` without re-validating. Duplicating the check in the sender would create drift risk for no security gain (the sender never accepts a client-supplied URL).

## SQL / TS state parity

`src/lib/notifications/delivery-states.ts` and the `notification_deliveries_state_check` CHECK must agree:

```
PENDING · PROCESSING · ACCEPTED · RETRY_PENDING · FAILED · SUPPRESSED · EXPIRED
```

Terminal: `ACCEPTED`, `FAILED`, `SUPPRESSED`, `EXPIRED`. Adding a state requires editing **both** and is caught by the dry-run plus unit tests.
