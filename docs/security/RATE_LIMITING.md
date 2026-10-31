# Rate Limiting Architecture

Getnayi rate-limits **both** applications — the public app (`getnayi.com`) and the
standalone admin panel (`admin.getnayi.com`) — from one shared route registry,
with per-route, per-method policies that an administrator can change in the Admin
Panel without a code change or a redeploy.

Last full audit: **2026-10-30**. Counts in this doc come from
`npm run verify:rate-limits` and go stale when routes are added — the command is
the source of truth, not this page.

## TL;DR

| | Main app | Admin app |
| --- | --- | --- |
| Route files | 98 | 62 |
| Method policies | 118 | 99 |
| Counters | `rl:main:{key}:{METHOD}:…` | `rl:admin:{key}:{METHOD}:…` |
| Override table | `main_rate_limit_policies` | `admin_rate_limit_policies` |
| Enforcement point | `src/middleware.ts` | `apps/admin/src/lib/session.ts` (+ `proxy.ts` edge backstop) |
| Policy loader | `src/lib/main-rate-limit-policy.ts` | `apps/admin/src/lib/rate-limit-policy.ts` |

Both apps read their route inventory and hardcoded defaults from the **same
byte-identical module**: `src/lib/rate-limit-registry.ts` /
`apps/admin/src/lib/rate-limit-registry.ts`. `npm run verify:lib-fork` fails if the
two copies drift.

## Components

1. **Route registry** — `rate-limit-registry.ts` (shared, byte-identical).
   Declares every route pattern, the HTTP methods it exposes, an auth level, a
   documentation category, and the hardcoded default policy per method. Route keys
   are derived deterministically from the pattern by `routeKeyFromPattern()`
   (`/api/users/[id]` → `users-id`). The only explicit `key` overrides are legacy
   admin keys already stored in the DB — see *Route keys* below.

2. **Policy loaders** — one per app, each with a 30-second in-process cache:
   - Main: `src/lib/main-rate-limit-policy.ts` → `resolveMainPolicy(key, method)`
   - Admin: `apps/admin/src/lib/rate-limit-policy.ts` → `resolvePolicy(key, method)`

   Resolution order (both apps): dev-only override (main only) → enabled DB row for
   `(key, METHOD)` → enabled DB row for `(key, "*")` → registry default.

3. **Counter store** — `rate-limit-store.ts` (shared, byte-identical). Fixed-window
   on Upstash Redis: key `rl:{bucketStart}:{bucket}`, aligned to the minute. Falls
   back to an in-process sliding-window Map when Redis is unreachable.

4. **Enforcement chokepoints**:
   - Main: `src/middleware.ts` runs the global `PROXY` ceiling (300/min per IP) and
     the route policy in parallel, and returns `429` + `Retry-After` +
     `X-RateLimit-*`.
   - Admin: `requireAdminWithRateLimit()` (`apps/admin/src/lib/session.ts`) applies
     the route policy after auth; `proxy.ts` adds a 120/min per-IP edge backstop and
     `rateLimitGuard()` a 300/min per-IP ceiling.

5. **Admin console** — `apps/admin/src/app/(panel)/security/rate-limits/page.tsx`,
   driven by `GET/POST/DELETE /api/admin-rate-limits`.

## Route keys

Almost every key is derived from the route pattern. Two deliberate exceptions:

- **Explicit overrides** (legacy admin keys already in `admin_rate_limit_policies`):
  `users-purge`, `categories-image`, `categories-transfer`, `applications-id`.
  These live in `ADMIN_LEGACY_KEYS` and in the reviewed allowlist in
  `scripts/rate-limit-coverage.mjs`. New routes must **not** add an override.
- **One pattern, two keys by method**: `/api/users` resolves `GET`/`PATCH` → `users`
  and `POST` (plan grant) → `users-plan-grant`. This is how a read at 60/min and a
  sensitive mutation at 10/min coexist on one path.

Duplicate mappings found in the pre-audit inventory and removed:

| Removed key | Resolution |
| --- | --- |
| `users-plan` | shadowed by `users`; the POST case is now `users-plan-grant` |
| `legal-versions` | shadowed; `/api/legal/[id]/versions` → `legal-id-versions`, `/api/legal/versions/[id]` → `legal-versions-id` |
| `deals` covering two paths | `/api/deals` keeps `deals`; `/api/deals/[id]` now derives `deals-id` |
| `promotions-id` | orphan — no `/api/promotions/[id]` route file exists |
| `auth`, `gate` | pages, not API routes — deleted |

The last three were found by the console's **orphaned** filter, not by hand: a row
exists for a key the registry cannot match. After reconciliation the admin table has
one row per registry key (63), all disabled.

## Scope semantics

The scope decides how a counter is dimensioned. The method is **always** part of
the key, so `GET` and `PATCH` on one path never share a budget.

| Scope | Main-app key | Admin-app key | Meaning |
| --- | --- | --- | --- |
| `ip` | `rl:main:{key}:{M}:ip:{ip}` | `rl:admin:{key}:{M}:{ip}` | per trusted client IP |
| `user` | `rl:main:{key}:{M}:user:{userId}` | `rl:admin:{key}:{M}:{userId}` | per authenticated account |
| `admin` | `rl:main:{key}:{M}:admin:{userId}` | `rl:admin:{key}:{M}:{adminId}` | per admin account |
| `global` | `rl:main:{key}:{M}` | `rl:admin:{key}:{M}` | shared by all callers |

A guest on a `user`-scoped route falls back to `anon:{ip}`, so a missing session can
never escape the limit. Every admin route uses `admin` scope.

The `rl:main:` / `rl:admin:` prefix is a **namespace**, not decoration: both apps
share one Upstash database, and a route key like `me` exists in both. The prefix is
what keeps an admin counter from consuming a main-app budget.

## Trusted client IP extraction

`ipKey()` / `trustedIpFromHeaders()` resolve the caller in this order:

1. `x-real-ip` — set by Vercel's edge; client values are stripped.
2. `x-vercel-forwarded-for` — Vercel's own chain; **leftmost** hop is the client.
3. `x-forwarded-for` — **rightmost** hop (trusted-proxy convention).

Invalid or missing values collapse into one `unknown` bucket. That is fail-closed:
an unresolvable caller is limited as a group, never unlimited. The same helper is
shared by the middleware, the proxy and the route guard so layers cannot disagree
about who the caller is.

## Route coverage

`npm run verify:rate-limits` (`scripts/rate-limit-coverage.mjs`) walks
`src/app/api/**/route.ts` and `apps/admin/src/app/api/**/route.ts`, extracts the
exported HTTP methods, and fails on **seven** checks:

1. Unclassified route file (no registry spec) — the route would be unlimited.
2. Exported method with no policy (neither exact nor `*`).
3. Stale registry entry (spec with no route file on disk).
4. Duplicate `(app, key, method)`.
5. Main-app key override that is not exactly `routeKeyFromPattern(pattern)`.
6. Admin category outside the DB enum.
7. Admin key override not in the reviewed allowlist.

Current result: **98 main + 62 admin route files fully classified (118 + 99 method
policies)**. The report is written to `reports/rate-limits/coverage.{json,md}`
(gitignored). The gate runs in CI (a step in `ci.yml`), in the pre-commit hook when a
staged change touches an API route or the registry, and standalone.

Categories (documentation, not enforcement): `read`, `write`, `search`, `analytics`,
`auth`, `upload`, `comment`, `bulk`, `purge`, `health`, `webhook`, `expensive`,
`sensitive`, `destructive`. The admin table stores the original 7-value enum; the
main table stores text so a new category needs no migration.

## Policy resolution

```
1. Dev override          RATE_LIMIT_DEV_OVERRIDES (main only, never in production)
2. DB row (key, METHOD)  enabled=true
3. DB row (key, "*")     enabled=true
4. Registry default      always present for a matched route
```

`enabled=false` means "use the hardcoded default". A row can only *override*
protection; it can never remove it. There is no value of any row that yields
"no limit" for a registered route.

## Cache behaviour

- TTL: **30 s** per instance (both apps). Main uses a **5 s** failure-cache after a
  DB read error so an outage does not hammer Supabase.
- The admin API invalidates the **admin** instance cache immediately on write, so a
  panel change is enforced on the next request on that instance.
- Other instances converge within the 30 s TTL. The main app's cache is only
  invalidated by TTL, so a main-app change is live within 30 s everywhere.
- The main app caches the resolved policy only; the counter itself is always the
  shared Redis counter, so enforcement is global even while policies lag.

## Failure behaviour

| Failure | Result |
| --- | --- |
| Redis unreachable | per-process in-memory fallback; limits hold per instance only (logged loudly) |
| Policy read fails (main) | registry default; 5 s failure cache |
| Policy read fails (admin) | registry default |
| Policy row malformed | treated as absent → registry default |
| Registry has no match | no route policy; the global ceiling still applies |

No failure path returns "allow without any limit".

## Response shape

A blocked request returns **429** with:

- `Retry-After` — seconds until the fixed window rolls over (aligned to the minute).
- `X-RateLimit-Limit` — the enforced limit.
- `X-RateLimit-Window` — window in seconds.
- `X-RateLimit-Scope` — `ip` | `user` | `admin` | `global`.
- `X-RateLimit-Policy` — `{app}:{key}:{METHOD}` (e.g. `main:health:GET`).

Allowed responses carry the same `X-RateLimit-*` set so a client can observe its
budget without waiting for a 429.

## Security posture

1. **Fail closed** — every error path falls back to a limit, never to no limit.
2. **IP spoofing** — buckets are keyed off `ipKey()` only; raw client headers never
   choose a bucket.
3. **RLS deny-all** — both policy tables are `enable row level security` with a
   `using (false)` policy; only the service role (server code) reads or writes.
4. **Audited writes** — every upsert/disable/delete records the previous row via
   `logAdminAction` (`rate-limit.policy.upsert` / `.disable` / `.delete`).
5. **No key leakage** — the admin API never returns the service-role key; the main
   policy loader runs server-side only.
6. **Validated input** — `validatePolicyInput()` enforces app, known key, registered
   method, scope enum, `1 ≤ limit ≤ 100000`, `1 ≤ window ≤ 86400`, admin category
   enum — before any write.

## Known limitations

1. **Fixed window on Redis** — a burst spanning a minute boundary can admit up to 2×
   the configured limit (e.g. 60 at `:59.9`, 60 at `:00.1`). The in-memory fallback
   is sliding, so behaviour differs by backend. Accepted for current scale.
2. **In-memory fallback is per-instance** — without Upstash, limits do not hold
   across serverless instances. The store logs a CRITICAL line whenever it degrades.
3. **Admin auth runs first** — `requireAdminWithRateLimit` authenticates before
   consuming the route bucket, so unauthenticated requests never consume it. Flood
   protection is still layered: proxy 120/min IP + `rateLimitGuard` 300/min IP.
4. **Main-app cache is TTL-only** — no cross-instance invalidation; a main policy
   change is live within 30 s, not instantly, on instances that did not serve the
   write.
5. **Multi-instance propagation is not locally exercisable** — local E2E runs on a
   single dev server. Shared counters + the 30 s TTL are the mechanism; staging
   Vercel instances are the right place to observe real propagation.
6. **Route coverage is a registry-walk, not a runtime probe** — a route reached only
   through a catch-all or a dynamic rewrite that is *not* a `route.ts` file would not
   be discovered. All current API routes are `route.ts` files.
7. **`OPTIONS` is not policy-checked** — CORS preflight returns at `src/middleware.ts`
   before route matching, deliberately: a preflight carries no body and no credentials,
   so limiting it only breaks legitimate cross-origin clients. The global `proxy:`
   IP ceiling (300/min) still applies. Do not "fix" this by registering `OPTIONS`
   policies; they would never execute.
8. **`user`-scope subject is now signature-verified** — the bucket dimension comes
   from `verifyAccessTokenSubject()` (`src/lib/jwt-verify.ts`), which verifies the
   Supabase access token offline against the project JWKS (the project signs with
   ES256, so only a public key is needed — no secret in the edge, preserving the
   SEC-016 posture). This closed the gap where `sessionClaims()` — which decodes the
   payload *without* checking the signature, deliberately, for the MFA ticket binding
   — was used as a bucket dimension. A forged or edited token now yields `null` and
   the request is counted in the **IP** bucket instead, never in an
   attacker-chosen one and never without a limit. Failure is closed: an unreachable
   JWKS, unknown `kid`, bad signature or expired token all fall back to IP. Cost is
   one JWKS fetch per instance per 10 min (60 s on failure); the ECDSA check is
   sub-millisecond Web Crypto. See DEBT-024 (now fixed) and
   `src/lib/jwt-verify.test.ts`.
9. **Enforcing the registry defaults: measured impact** — with
   `main_rate_limit_policies` empty, every route enforces its registry default. The
   relevant split is by whether the route already limited itself:
   - **59 of 98** main route files already call the limiter with a named constant
     (`UPLOAD`, `LOGIN`, `FEEDBACK`, …) that the registry mirrors, so the middleware
     adds a *second* bucket keyed by route + method. When the numbers agree this is
     behaviour-neutral (29 route/method pairs in that state today). It becomes a bug
     only if the registry is ever made **tighter** than the route's own constant —
     that silently overrides a number chosen for that endpoint, so
     `scripts/rate-limit-coverage.mjs` now **fails the build** on it (`TIGHTER THAN
     ROUTE`), with equal limits correctly treated as harmless.
   - **17 newly-enforced route/method policies** sit on routes with no limiter of
     their own; this is the genuinely new protection. All are ≥ the ceilings below.

   The tightest policies are therefore on routes that were *already* rate limited at
   the same number: 3/h (`POST /api/billing/plan-change`, `GET /api/me/export`),
   5/h (`POST /api/videos/create-upload`, creator/brand applications). Of the newly
   enforced set the tightest real-user-facing default is `POST /api/brand/profile` at
   10/hour (a brand onboards once, so it should not bind); cron routes are `global`
   at 2/min, which is per-deployment and raised automatically if a cadence ever
   changes. Every one of these is overridable live from the admin console. Do not
   read this as "nothing changed" — read it as "the changed surface was measured,
   and the tight numbers are pre-existing ones".

## Testing

```bash
# Root suite (registry, main policy loader, main enforce)
npx vitest run src/lib/rate-limit-registry.test.ts src/lib/main-rate-limit-policy.test.ts

# Admin suite
cd apps/admin && npx vitest run --config vitest.config.ts

# Route-coverage gate (fails on any unclassified route)
npm run verify:rate-limits
```

Live verification scripts and the full test plan are in
`docs/testing/RATE_LIMIT_TEST_PLAN.md`. The two-app policy workflow is documented in
`docs/security/ADMIN_RATE_LIMIT_MANAGEMENT.md`.

## Related files

- `src/lib/rate-limit-registry.ts` — shared route inventory + defaults
- `src/lib/main-rate-limit-policy.ts` — main policy loader/cache + dev override
- `src/lib/main-rate-limit-enforce.ts` — main bucket key + response headers
- `src/middleware.ts` — main enforcement chokepoint
- `apps/admin/src/lib/rate-limit-policy.ts` — admin loader + two-app CRUD
- `apps/admin/src/lib/rate-limit-config.ts` — registry adapter for the panel
- `apps/admin/src/lib/session.ts` — admin enforcement
- `apps/admin/src/proxy.ts` — admin edge backstop
- `apps/admin/src/app/api/admin-rate-limits/route.ts` — policy management API
- `scripts/rate-limit-coverage.mjs` — coverage gate + report
- `supabase/migrations/202610290001_admin_rate_limit_policies.sql` — admin table
- `supabase/migrations/202610300001_main_rate_limit_policies.sql` — main table + reconciliation

## Change history

- 2026-10-29: DB-backed admin policy table (65 seeded rows, single-app).
- 2026-10-30: Verified scopes, resolution and endpoint coverage; corrected window
  semantics to fixed-window-on-Redis; live E2E 19/19.
- 2026-10-30: Two-app, method-aware rewrite — shared registry, main-app enforcement
  in middleware, `main_rate_limit_policies`, duplicate keys removed, route-coverage
  gate added.
- 2026-10-31: Independent review pass. Fixed `.gitignore` reporting directory that,
  unanchored, also ignored the app's own `reports` sources;
  `apps/admin/src/lib/rate-limit-config.test.ts` no longer resolves its route tree
  from `process.cwd()` (the root `npm test` runs it from the repo root, where it
  silently walked the MAIN app's routes and failed — this is what had kept CI red).
  Documented the `OPTIONS` exemption, the unverified `user`-scope subject, and the
  registry defaults as a traffic-shaping decision.
