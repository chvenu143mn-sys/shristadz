# Admin Rate-Limit Management

How an administrator changes a rate limit for either application from the Admin
Panel, and what happens underneath.

This is the operator guide. The enforcement internals are in
`docs/security/RATE_LIMITING.md`.

## What you can change

From `/security/rate-limits` in the admin panel you can, **per application, per
route, per HTTP method**:

- enable or disable an override (disabled = use the hardcoded default);
- set the request limit (1 – 100 000);
- set the window in seconds (1 – 86 400);
- choose the scope (`ip`, `user`, `admin`, `global`);
- set the documentation category;
- add a note explaining the choice;
- see the hardcoded default next to every field;
- **Reset** a route back to its default (deletes the row).

Changes take effect **without a code change or a redeploy**. On the admin app they
are enforced on the next request; on the main app within the 30-second policy cache
TTL.

## Two applications, one console

The panel manages both namespaces from one table view. Use the **Application**
filter to switch between:

| Application | Table written | Who reads it |
| --- | --- | --- |
| `admin` | `admin_rate_limit_policies` | `apps/admin` (`resolvePolicy`) |
| `main` | `main_rate_limit_policies` | `src/middleware.ts` (`resolveMainPolicy`) |

The two rows are independent. Writing a `main` policy never touches the admin table
and vice versa — verified by `scripts/verify-rl-e2e-method-aware.mjs`.

## Per-method policies

`(route_key, method)` is the primary key, so **`GET` and `POST` on the same path are
separate policies with separate counters**. The editor exposes a **Method** dropdown
listing only the methods the route actually exports; `*` is offered as the
"all methods without a specific row" fallback.

Worked example — `/api/users`:

| Method | Key | Default | Why |
| --- | --- | --- | --- |
| GET | `users` | 60/min | list read |
| PATCH | `users` | 20/min | profile update |
| POST | `users-plan-grant` | 10/min | sensitive plan change |

Exhausting the GET budget does **not** block POST — they are different buckets.

## Filters and columns

- **Application** — main / admin / all.
- **Method** — GET / POST / PATCH / DELETE / PUT / `*` / all.
- **Category** — the documentation category.
- **Source** — `override` (a live DB row), `default` (hardcoded), `orphaned` (a row
  whose route key no longer exists in the registry).
- **Search** — matches route key, pattern and notes.

The header summary reports `total`, `overridden`, `usingDefault`, `orphaned`, plus
`main` / `admin` counts, and the registry's own route/method/key counts.

**Orphaned rows** are surfaced, not hidden. They are rows for keys the registry no
longer defines. They are inert (nothing matches them) but should be deleted so the
table reflects reality. When a route is removed in code, its row appears here. The
2026-10-30 reconciliation found and removed one real orphan this way —
`promotions-id`, seeded for an `/api/promotions/[id]` route that does not exist.

## Editing a route

Opening a row shows editable fields on the left and the **effective policy preview**
on the right — what will actually be enforced, given the current DB row and the
registry default. The preview is the answer to "what will happen if I save this?",
before saving.

Saving with **Enabled = off** deletes nothing: it writes `enabled=false`, which means
"fall back to the default". Use **Reset** when you want the row gone entirely.

## API

Base: `/api/admin-rate-limits`. Every method goes through
`requireAdminWithRateLimit` — admin session, MFA and idle-timeout are all enforced
before anything else, and the management API is itself rate-limited.

### `GET /api/admin-rate-limits`

Query params: `app=main|admin|all`, `method=GET|…|all`, `category=…|all`,
`status=all|override|default|orphaned`, `q=<text>`.

Response: `{ policies, summary, registry, filters }`. `policies` is the complete
method-aware view; `registry` is `registrySummary()`.

### `POST /api/admin-rate-limits`

```json
{
  "app": "main",
  "routeKey": "feed",
  "method": "GET",
  "enabled": true,
  "limitCount": 60,
  "windowSeconds": 60,
  "scope": "user",
  "category": "read",
  "notes": "why"
}
```

Validated by `validatePolicyInput()` before the write: the app must be `main` or
`admin`; the key must exist in that app's registry; the method must be registered for
that key (or `*`); scope must be in the enum; `1 ≤ limitCount ≤ 100000`;
`1 ≤ windowSeconds ≤ 86400`; the admin category must be in the DB enum.

### `DELETE /api/admin-rate-limits?app=main&routeKey=feed&method=GET`

Deletes the exact `(route_key, method)` row. The default is restored.

## Audit trail

Every write logs the **previous row** and the new values via `logAdminAction`:

| Action | When |
| --- | --- |
| `rate-limit.policy.upsert` | enabled write |
| `rate-limit.policy.disable` | write with `enabled=false` |
| `rate-limit.policy.delete` | DELETE |

Each row records `resource_type` = the table written, `resource_id` =
`{app}:{routeKey}:{method}`, a `before` snapshot (the exact `(key, method)` row, with
no wildcard fallback) and an `after` object. The before-snapshot uses
`getExactPolicyRow`, so editing `GET` never records the `*` row as if it were the one
being overwritten.

## Permissions

- Session gate: `requireAdminWithRateLimit` (`apps/admin/src/lib/session.ts`).
- Tables: RLS enabled with a `using (false)` policy for `authenticated`/`anon`; only
  `service_role` (server code) can read or write. `main_rate_limit_policies` has the
  same deny-all posture and an explicit `grant` to `service_role` documenting intent.
- The service-role key never leaves the server; every read/write goes through
  `createAdminClient()` in admin server code.

## Safe-value guidance

| Category | Typical limit | Scope | Notes |
| --- | --- | --- | --- |
| read | 60/min | admin / user | generous; browse pages fire several GETs |
| write | 20/min | admin / user | interactive mutations |
| sensitive | 5–10/min | user / admin | billing, plan, MFA |
| destructive | 3/min | admin | purge, hard delete |
| webhook | 100+/min | ip | provider bursts; keep generous |
| upload | per-hour | user | expensive; pair with hourly caps |
| health | 60/min | ip | probes; never tighten below the monitor's poll rate |

Two rules of thumb:

1. Never set a limit below the rate a legitimate client actually needs — the health
   check poll rate, the webhook burst size, the upload cadence.
2. Prefer `user`/`admin` scope over `global` for interactive routes, so one account
   cannot exhaust everyone's budget.

## Operational notes

- **Cache lag**: admin-API writes invalidate the local instance cache immediately;
  every other instance converges within 30 s. A direct SQL-editor write is subject to
  the same 30 s TTL on both apps.
- **Redis down**: the store degrades to per-instance in-memory counters and logs a
  CRITICAL line. Limits still enforce per instance; they just are not global. Do not
  treat the fallback as the bug — check `UPSTASH_REDIS_REST_URL`/`_TOKEN` first.
- **Rollback**: `DROP TABLE IF EXISTS public.main_rate_limit_policies;` disables all
  main-app overrides (defaults still apply). Admin reconciliation in that migration is
  data-only.
- **CI gate**: `npm run verify:rate-limits` is wired into `ci.yml` and the pre-commit
  hook, so a new `route.ts` with no registry entry cannot land unnoticed. The admin
  registry-adapter suite (`rate-limit-config.test.ts`) additionally fails the root
  `npm test` if the console and the registry ever disagree. Note both this suite and
  every path-resolving admin test must work from the repo root **and** from
  `apps/admin` — CI only ever uses the former.

## Verification

```bash
# Console UI behaviour (filters, preview, save body, method-move, reset)
# Runs in `npm test` / CI; no admin session needed (fetch is mocked).
cd apps/admin && npx vitest run "src/app/(panel)/security/rate-limits/page.test.tsx"

# The same console, driven for real in Chromium: real admin session + real gate
# cookie (Playwright can set HttpOnly cookies), real filter/save/reset clicks,
# real DB writes, cleanup + DB re-read in `finally`. Needs the admin dev server
# on :3001 and a clean DB before/after — it is a manual command, not a CI gate.
node scripts/verify-rl-console-ui.mjs

# Both apps' console + API, method-aware, on a local admin dev server
node scripts/verify-rl-e2e-method-aware.mjs

# Main-app enforcement through the middleware (local main dev server)
node scripts/verify-main-rl-e2e.mjs

# Original single-app flow (admin)
node scripts/verify-rl-e2e.mjs
```

See `docs/testing/RATE_LIMIT_TEST_PLAN.md` for the full plan and evidence.
