# Notification Aggregation

Status: **implemented** (2026-11-02) for LIKE; COMMENT/REPLY/FOLLOW remain future work.

Problem being solved: repeated likes on the same video each created a new
notification, flooding the recipient with near-identical rows. Aggregation
collapses them into one open LIKE row with an actor count, within a 24h
sliding window (refreshed on each collapse). Scope: push dispatch only —
in-app rows and the aggregated-actor-list UI are separate follow-ups (see
Residual design).

## What ships

- **LIKE aggregation** in the `dispatch_push_on_notification()` AFTER INSERT
  trigger function (Postgres, attached to `public."Notification"`; applied in
  `supabase/migrations/202611020001_like_aggregation.sql`, with the cap fix in
  `202611140005_fix_like_aggregation_cap_and_error_guard.sql`):
  - Repeated likes on the same video within 24h collapse into the existing
    open LIKE notification.
  - "Open" = `isRead = false` on a LIKE row for the same user+video within
    the 24h window. A read/closed row does not aggregate: the next like
    opens a fresh row (and may itself start aggregating).
  - Mechanics: the trigger (AFTER INSERT) finds the existing open row,
    bumps `data.actorCount`, appends the actor to `data.actors` (capped at
    6 entries; the count and title keep growing beyond the cap), rewrites
    title/body through the template, DELETEs the freshly-inserted row (it is
    never dispatched), and refreshes `createdAt` to slide the window.
  - `actorCount` counts distinct actors in the window (one LIKE per user per
    video is enforced upstream, so repeats by the same actor are not double-
    counted defensively).
  - Title format: `"<first actor> and N others liked your video"` for N>0,
    or `"<first actor> liked your video"` for a single actor. Body carries
    the same prefix.
  - Legacy rows (actorId/actorName without an `actors` array) are migrated
    in-place: the original actor is seeded as the first `actors` entry, so
    it is never lost.
  - Failure isolation: if any aggregation step raises, the trigger catches
    the error and falls through to the normal dispatch path — the user's
    LIKE is never lost and the notification still dispatches un-aggregated.
  - Window semantics: sliding — the 24h window is measured from the
    surviving row's refreshed `createdAt`; a like >24h after the last
    collapse opens a new row.

## Verified

Behavioral test in a rolled-back transaction: two likes on one video within 24h →
exactly one open LIKE notification, `actorCount=2`, both actors listed, title
"venu and 1 others liked your video". (Cap overflow, >24h separation, legacy
rows, and the error path are covered by the trigger-level fixes in
`202611140005`; a regression test for these is a follow-up.)

## Residual design

- COMMENT/REPLY/FOLLOW aggregation — same *concept*, but each has a different
  shape (COMMENT/REPLY are threaded; FOLLOW has no videoId) and is a
  separate implementation, not a drop-in reuse.
- UI in the app showing the aggregated actor list (in-app rows currently
  remain separate per event).
