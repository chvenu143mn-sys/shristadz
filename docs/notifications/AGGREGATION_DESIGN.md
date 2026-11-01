# Notification Aggregation (design)

Status: **design** — not yet implemented in producers.

## Goal

Prevent low-value repeated events from spamming a user, e.g. 12 separate LIKE
pushes for one video within an hour. Example result text: "Venu and 12 others
liked your video."

## Existing foundation

- Like-notification **deduplication** exists (`20260905100800_gf04_like_notification_dedupe.sql`): repeated likes within 24h update the existing notification row rather than inserting a new one. This is the base the aggregation builds on.
- The ledger `notification_deliveries` has per-device idempotency keys — re-running a producer is safe.

## Proposed mechanics (not yet implemented)

1. Producer-level aggregation: in the LIKE producer RPC, on a new like for (target video, actor already liked → no-op), **update** the existing open LIKE notification:
   - bump `data.actorCount` (+1),
   - recompute title/body through a template ("{a} and {n} others liked your video").
2. Record `data.actorIds` capped (e.g. 5 IDs) for the in-app list.
3. TTL resets per dedupe window; quiet-hours/priority unchanged.

## Guardrails

- Never delete historical rows; only mutate the open dedupe window.
- Keep the in-app notification record consistent with the aggregated push text.
- Aggregation applies to `LIKE` first; COMMENT/REPLY follow later.

## Files to touch later

- `src/lib/notifications/types.ts` (template keys), producer RPCs in `supabase/migrations/...` (e.g. `toggle_like`), plus a migration for `data.actorCount`/`actorIds` and a test in `src/lib/notifications/`.
