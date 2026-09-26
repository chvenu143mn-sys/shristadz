# Feature gaps

Phase 24 — features the UI promises, features that are disconnected, and dead code.

## Broken navigation — one `FIXED`, one still open

| Where | Problem | Status |
|---|---|---|
| `SearchNext.tsx:732,748` | people/brand results href'd `/creator/${username}` and `/brand/${username}`; those routes require a **GUID** → *Creator not found* | **FIXED (F5)** |
| `ActivityClient.tsx:32` | falls back to `/creator/${actorId}` only when `actorUsername` is missing (correct GUID usage) | OK |

## Incomplete features — `UNRESOLVED`

| Surface | Says | Reality |
|---|---|---|
| `CreatorWorkspaceClient.tsx:227` | *"Analytics coming soon" / "Your video analytics dashboard is being prepared."* | per-video analytics already ships at `/settings/media/[id]/analytics` via `get_video_analytics` + `canViewAnalytics` |
| `plan-presentation.ts:46-52` | 720p/1080p, priority review, verified badge | not implemented (see `COPY.md`) |

## Advertised UI with no backend — `UNRESOLVED`

- **Search → Creators / Brands**: `search_all` filters `u."role" = 'CREATOR'` /
  `'BRAND'`, but the live database has only `USER` (24) and `ADMIN` (4) — the other
  **83 `USER` rows are orphans with no matching `auth.users` row** — with
  `CreatorProfile = 0` and `BrandProfile = 0`. Both tabs can **never** return a row.
  Meanwhile 2 users have published 10 videos with `role = 'USER'`, because upload
  does not require the CREATOR role today (the "require role='CREATOR' for uploads"
  setting is off). Evidence and options in `REMAINING_ISSUES.md`.
- **Product click counts**: `record_product_click` is granted to `anon`/`authenticated`
  but has **no caller** anywhere in the repo, while `GET /api/products/[id]/clicks`
  reads its output.

## Dead routes advertised by the flow guard — `UNRESOLVED`

`src/lib/flow/state.ts` lists `/verify-email` (real route: `/auth/verify-email`),
`/waitlist`, `/logout`, `/settings/delete`. `PersistentChrome.tsx:26` excludes
`/^\/verify-email/`, matching no real route. They will 404 if anything starts
honouring them.

## Orphan / disconnected routes — `UNRESOLVED`

`/hashtags`, `/search`, `/best/[slug]` have no in-app link; they are reachable only
via sitemap or the dead `src/constants/index.ts` NAV.

## Dead code — `UNRESOLVED (cleanup)`

| Item | Note |
|---|---|
| `src/constants/index.ts` (incl. `NAV`) | never imported |
| `components/landing/LandingForm.tsx`, `WaitlistForm.tsx` | unreachable — `/` always redirects to `/feed` |
| `components/states/EmptyState.tsx` | referenced only by its own test |
| `services/analytics.ts` | stub file (`// STUB FILE`), sole consumer logs in dev only |
| 16 API routes with no caller | `billing/status`, `billing/plan-change`, `suggestions`, `trending`, `products`, `products/[id]`, `brands*`, `creators*`, `push/test`, `push/status`, `me/delete`, `legal/[slug]`, `users/[id]`, `users/[id]/liked` — four of them fully public |
| Dead DB RPCs | `approve_creator_application`, `reject_creator_application`, `record_product_click`, `upsert_product_from_link`, `get_retention_cohorts`, `get_blocked_user_ids`, `record_landing_test` |
| `ActivityClient` / `AlertsClient` "Sign in…" branches | unreachable: `(main)/layout` already redirects anonymous users |

## Clean areas — `VERIFIED`

- Zero `TODO` / `FIXME` / `XXX` / `HACK`, zero `href="#"`, zero "under construction"
  in `src/`.
- All disabled buttons are loading/busy/saving state-gated; the only onClick-less
  buttons spread `{...rest}` (`ui/Chip.tsx`, `ui/ListRow.tsx`).
- Only one feature flag: `src/lib/redis.ts` `isEnabled`.
- No checkout/cart/payments in Phase 1 — external links only, as specified.

## Deferred by design — not gaps

Trigger/cron-only RPCs are correctly never called from TypeScript
(`check_report_limit`, `protect_comment_delete`, `protect_user_lifecycle`,
`plan_status_next`, `admin_audit_log_immutable`, `snapshot_metrics`,
`cleanup_platform_events`, `expire_video_upload_sessions`, `purge_expired_accounts`,
`invoke_edge_bunny_cleanup`, `archive_read_notifications`, `log_platform_event` …).
