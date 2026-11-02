# Notification Engine — Documentation Index

The unified notification engine: one authoritative pipeline, pluggable delivery
providers, one record per device.

| Document | Read it for |
|---|---|
| [ARCHITECTURE.md](./ARCHITECTURE.md) | The pipeline, data model, state machine, provider adapters, slice boundaries, and every defect found and fixed |
| [DATA_MODEL.md](./DATA_MODEL.md) | Tables, columns, constraints, indexes, RPCs, and the type/state reference tables |
| [../security/NOTIFICATION_SECURITY.md](../security/NOTIFICATION_SECURITY.md) | Threat model, SSRF control, native-token handling, secret locations |
| [../testing/NOTIFICATION_TEST_PLAN.md](../testing/NOTIFICATION_TEST_PLAN.md) | What is tested, what is validated, and **what cannot be tested yet** |
| [../deployment/NOTIFICATION_DEPLOYMENT.md](../deployment/NOTIFICATION_DEPLOYMENT.md) | Apply order, dry-run validation, rollout, and the FCM enablement runbook |

## Scope in one paragraph

The engine extends Getnayi's existing, working Web Push pipeline rather than
replacing it. `Notification` → trigger → `push_delivery_queue` → Edge Function
`send-push` stays the driver for Web Push. Added alongside: a native device
registry (`device_registrations`, FCM tokens kept separate from browser
endpoints), a per-device delivery ledger (`notification_deliveries`), a dormant
FCM provider adapter, and shared registries for notification types and deep
links. The first two defects fixed were user-visible and silent — see
ARCHITECTURE §7.

## Status

| Component | State |
|---|---|
| PWA Web Push | **Live and unaffected** |
| Shared TS registries + 146 tests | Green |
| Five migrations | **Written, dry-run validated, NOT APPLIED** |
| Edge Function changes | Type-checked (`deno check` exit 0), **NOT DEPLOYED** |
| Native FCM | **Dormant.** No Firebase project, no client app, no registered device |

> **Native push has never delivered anything to a real device.** No native
> client app exists, so no device can even register. Do not read the FCM
> adapter's presence as evidence that native push works — provider acceptance
> (HTTP 200 from FCM) is not delivery, and neither is a human reading it.
> Device-level verification steps are listed in
> `../deployment/NOTIFICATION_DEPLOYMENT.md` §3e.

## Conventions that apply here

- `Notification` columns are **camelCase and quoted** — include the quotes.
- `Notification.type` is **`text`, not an enum**, and live values are
  mixed-case. See the alias table in DATA_MODEL.md.
- `Notification.id` is **`text`** too — uuid-shaped in practice (140/140 rows),
  but nothing in the database enforces that. Do not describe it as a uuid column.
- The **preference gate** is applied by the sender against
  `user_notification_preferences`, keyed by the type map in
  `send-push/types.ts`, which must match the registry exactly. A preference
  column the UI exposes but no type maps to is a toggle that does nothing.
- Deep links are **same-origin relative paths**, never absolute cross-host URLs.
- Migrations are **additive and hand-applied**. Validate with
  `node scripts/dry-run-migrations.mjs <files>` first.
- The Edge Function carries **mirrored copies** of three modules (it cannot import
  from `src/`): `routes.ts`, `delivery-states.ts` and `types.ts`.
  `src/lib/notifications/edge-mirror.test.ts` fails on drift, including
  key-for-key parity of the **preference and priority tables** — the pair that
  had silently drifted and made the "Platform updates" toggle inert.
