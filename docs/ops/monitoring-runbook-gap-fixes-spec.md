# Monitoring Runbook Gap Fixes Spec

**Status:** proposed for implementation plan
**Date:** 2026-11-29

## Goal

Close the seven operational gaps from the `Monitoring_Runbook_2AM.pdf` recheck without inventing evidence or committing to a vendor:

1. external uptime/phone alerting
2. `/health/live` and `/health/ready`
3. error tracking with release/request correlation
4. status page
5. proven backup restore and postmortem evidence
6. feature flags / kill switches
7. stale ops docs

## Constraints

- Vendor-neutral wiring: app code/config must accept webhook URLs and generic payloads; no vendor account, token, or paid credential is touched by this change.
- No new product dependency unless an official SDK is explicitly required. Prefer existing webhook and Supabase primitives.
- No secrets in tracked files. Env examples may name variables but must not contain values.
- Do not fabricate restore drill or postmortem facts. A drill script may generate evidence only from a verified restore; docs must say "not yet performed" until then.
- Docs must describe actual routes and flags. Stale claims are removed or corrected.
- Existing uncommitted user work is not included in this change.

## Architecture

### Health

- `/api/health/live`: process-local liveness, no dependency checks, fast 200.
- `/api/health/ready`: DB dependency check, 200 only when all dependencies succeed, 503 otherwise.
- Keep `/api/health` as the legacy detailed route but point docs at the new split.

### Alert routing

- A generic `routeAlert` sends JSON webhook payloads to `ALERT_WEBHOOK_URL`.
- Critical alerts may also be sent to `ALERT_PHONE_WEBHOOK_URL`; the app does not know vendor semantics.
- `ALERT_ROUTING_ENABLED=1` is required; missing URL is inert; delivery failures are swallowed after bounded attempts.
- Severity is limited to `critical | warning | info`.

### Error tracking

- `POST /api/errors` accepts client/server error reports with `{ message, stack?, url?, requestId? }`.
- The bridge routes through alert routing and preserves `x-gn-rid` from `src/lib/http.ts`.
- `ERROR_REPORTING_ENABLED=1` is required; `ERROR_REPORTING_WEBHOOK_URL` may override the generic destination.
- This is a vendor-neutral bridge, not a Sentry SDK integration.

### Status page

- `GET /api/status` returns a minimal public read model: `{ status: "operational" | "degraded", generatedAt }`.
- It reuses readiness and `MAINTENANCE_MODE`; it exposes no admin data.
- An external status page can poll this route; the repo does not host a UI status page.

### Backup/DR and incidents

- `scripts/restore-drill.mjs` is a real CLI scaffold that requires a source backup and a temporary restore target and writes evidence only when row counts and a deterministic sample match.
- Evidence lives at `docs/ops/restore-drill-evidence.json`; until a real run succeeds, docs state "not yet performed".
- `docs/ops/incident-log.md` and `docs/ops/incident-response.md` contain a truthful postmortem template with unknown fields, not a fabricated incident.

### Feature flags

- Implement `isFeatureEnabled` with an env-driven registry: `FEATURE_FLAGS="feed.rail=1,feed.dock=0"`.
- Default unknown flags to false; only known names can be enabled.
- No admin feature-flag UI exists, and the `POST /api/feature-flags` route does not exist. Update stale docs accordingly.
- Wiring is deliberately out of scope: no feed/upload code reads `isFeatureEnabled` in this change. Docs must say the flags are declared but inert so nobody relies on a kill switch that does nothing.

### Docs truth guard

- `npm run verify:ops` scans ops/architecture/UI docs for removed/stale paths and surfaces.
- It fails on the admin-only `/api/health/detailed` path (the shipped probes are `/api/health/live` and `/api/health/ready`) and on the admin `/feature-flags` surface, which does not exist.

## Testing

- Unit tests for health, alert routing, error reporting, status, feature flags, restore evidence builder, and docs guard.
- Full project gate: typecheck, lint, CSS, illustrations, ops docs, visual regression, unit tests.
- No rendering-affecting UI changes are planned; visual suite must pass with zero baseline updates.

## Out of scope

- Buying or configuring external vendors.
- Real production restore drill execution (requires credentials and a backup).
- Real incident postmortem facts (requires an incident).
- Admin feature-flag UI.
