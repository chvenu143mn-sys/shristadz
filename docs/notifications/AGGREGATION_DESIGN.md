# Notification Aggregation

Status: **implemented** (2026-11-02) for LIKE; COMMENT/REPLY remain future work.

## What ships

- **LIKE aggregation** in `dispatch_push_on_notification` (`202611020001_like_aggregation.sql`):
  - Repeated likes on the same video within 24h collapse into the existing open LIKE notification.
  - `data.actorCount` and `data.actors` (capped list of actorId/actorName) are maintained.
  - Title/body become "X and N others liked your video".
  - The freshly-inserted row is deleted (never dispatched); the existing row's `createdAt` refreshes the dedupe window.
  - Legacy rows (actorId/actorName without an actors array) are handled: the original actor is never lost.

## Verified

Behavioral test in a rolled-back transaction: two likes on one video within 24h →
exactly one open LIKE notification, `actorCount=2`, both actors listed, title
"venu and 1 others liked your video".

## Residual design

- COMMENT/REPLY/FOLLOW aggregation (same pattern, different producers).
- UI in the app showing the aggregated actor list.
