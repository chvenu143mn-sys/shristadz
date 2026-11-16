# Notification Engine — Documentation Index

The unified notification engine: one authoritative pipeline, pluggable delivery
providers, one delivery record per device. This is an **index** — the design
detail lives in the sibling docs (which implement the invariants below); this
file is not an implementation plan.

Last reviewed: 2026-11-14.

## Index

| Document | Read it for |
|---|---|
| [ARCHITECTURE.md](./ARCHITECTURE.md) | The pipeline, data model, state machine, provider adapters, slice boundaries, and every defect found and fixed |
| [DATA_MODEL.md](./DATA_MODEL.md) | Tables, columns, constraints, indexes, RPCs, and the type/state reference tables |
| [NOTIFICATION_TYPES.md](./NOTIFICATION_TYPES.md) | The type registry, TTL/preference semantics, and how to add a type |
| [USER_PREFERENCES.md](./USER_PREFERENCES.md) | Per-user toggles and quiet hours |
| [RETRY_AND_RECOVERY.md](./RETRY_AND_RECOVERY.md) | Retry/lease/recovery contract and state machine mapping |
| [DELIVERY_RELIABILITY.md](./DELIVERY_RELIABILITY.md) | Delivery guarantees |
| [AGGREGATION_DESIGN.md](./AGGREGATION_DESIGN.md) | LIKE aggregation design and implementation status |
| [CAMPAIGNS_DESIGN.md](./CAMPAIGNS_DESIGN.md) | Campaign/approval workflow design and admin RPCs |
| [ADMIN_OPERATIONS.md](./ADMIN_OPERATIONS.md) | Admin console overview/devices/queue pages |
| [NATIVE_ANDROID_PUSH_MILESTONE.md](./NATIVE_ANDROID_PUSH_MILESTONE.md) | Native Android milestone: Expo app, device registration, verification limits |
| [../security/NOTIFICATION_SECURITY.md](../security/NOTIFICATION_SECURITY.md) | Threat model, SSRF control, native-token handling, secret locations |
| [../testing/NOTIFICATION_TEST_PLAN.md](../testing/NOTIFICATION_TEST_PLAN.md) | What is tested, what is validated, and **what cannot be tested yet** |
| [../deployment/NOTIFICATION_DEPLOYMENT.md](../deployment/NOTIFICATION_DEPLOYMENT.md) | Apply order, dry-run validation, rollout, and the FCM enablement runbook |

## Scope in one paragraph

The engine extends Getnayi's existing, working Web Push pipeline rather than
replacing it. `Notification` → trigger (`trg_notification_dispatch`, attached
in `202611140006`) → `push_delivery_queue` → Edge Function `send-push` stays
the driver for Web Push. Added alongside: a native device registry
(`device_registrations`, FCM tokens kept separate from browser endpoints), a
per-device delivery ledger (`notification_deliveries`), a dormant FCM provider
adapter, and shared registries for notification types and deep links. A native
client (`apps/mobile/`, Expo) exists and registers devices; FCM delivery itself
remains unverified (see Status).

## Status (as of 2026-11-14)

| Component | State |
|---|---|
| PWA Web Push | **Live and unaffected** |
| Shared TS registries + tests | Green (registry/edge mirror suites; edge-mirror 90+, fcm-adapter 20, sw-execution 18, SSRF adversarial 58) |
| Migrations `202610310001`–`006` (+ `202611010002` quiet hours, `202611081003` touch RPC, `202611140003`–`006` remediation) | **Applied / live** |
| Edge Function `send-push` | Deployed (auth path live-probed); mirrors drift-tested |
| Native FCM adapter | **Dormant.** `fcm.ts` is a no-op without Firebase credentials; no real-device FCM delivery has been verified |
| Native client (`apps/mobile/`) | Exists; registers devices via the device RPCs; delivery unverified |

> **Native push has never been verified end-to-end to a real device.** The
> Expo app exists and can register devices, but the FCM adapter is dormant (no
> Firebase project / service account), so provider acceptance is not evidence
> of delivery. Device-level verification steps are listed in
> `../deployment/NOTIFICATION_DEPLOYMENT.md` §3e. A native milestone doc
> asserting FCM 200s refers to adapter-level/synthetic evidence, not
> user-visible delivery.

## Conventions that apply here

- `Notification` columns are **camelCase and quoted** — include the quotes.
- `Notification.type` is **`text`, not an enum**, and live values are
  mixed-case. See the alias table in DATA_MODEL.md.
- `Notification.id` is **`text`** too — uuid-shaped in practice (140/140 rows),
  but nothing in the database enforces that. Do not describe it as a uuid column.
- The **preference gate** is applied by the `send-push` Edge Function against
  `user_notification_preferences`, keyed by `PREFERENCE_KEYS` in
  `send-push/types.ts` (drift-tested mirror of `SPECS` in
  `src/lib/notifications/types.ts`). A preference column the UI exposes but no
  type maps to is a toggle that does nothing.
- Deep links are **same-origin relative paths**, never absolute cross-host URLs.
- Migrations are **additive and hand-applied**. Validate with
  `node scripts/dry-run-migrations.mjs <files>` first.
- The Edge Function carries **mirrored copies** of `routes.ts`,
  `delivery-states.ts` and `types.ts` (it cannot import from `src/`);
  `src/lib/notifications/edge-mirror.test.ts` fails on drift, including
  key-for-key parity of the **preference and priority tables** — the pair that
  had silently drifted and made the "Platform updates" toggle inert.
