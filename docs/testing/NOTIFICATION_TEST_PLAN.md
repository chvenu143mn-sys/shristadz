# Notification Engine — Test Plan

**Date:** 2026-10-31 · **Plan:** unified notification backend (Plan 1)

---

## Scope and honesty statement

This plan separates what is **actually tested and passing** from what **cannot be tested yet because the thing under test does not exist**. The distinction is the point: a test suite that implies native delivery verification would be worse than one that admits the gap.

| Layer | State |
|---|---|
| Pure TS registries (types, routes, states, endpoint allowlist, SW allowlist) + the track route | **Tested — 56 assertions, all passing** |
| SQL migrations | **Validated** by read-only dry-run (applied twice, rolled back) |
| Edge Function | **Type-checked** (`deno check`, exit 0). Not executed in tests. |
| Web Push end-to-end | **Live in production**, not exercised by these tests |
| Native FCM | **Never tested** — no Firebase project, no service account, no device |

> **Test-run caveats, stated rather than smoothed over.** The root suite reports `1202 passed`, plus **one collection-only worker IPC timeout** in an untouched file (`productDetail.test.ts`) that passes in isolation; four React `act()` flakes seen in a *contended* run also pass in isolation (262/262 across those areas). The admin suite has **5 failures that are pre-existing concurrent rate-limit WIP** — the failing file is untracked, mentions no notification code, and no file under `apps/admin/` was modified by this work. Both are reported in full in the plan's Evidence section.

---

## 1. Automated tests

Run all:

```bash
npx vitest run src/lib/notifications/
```

Eleven files, 262 assertions (registry: 8+9+17+7 = 41; mirror 90; sw-routes 6; track route 9; FCM adapter 20; sw.js execution 18; adversarial SSRF 58; timing-safe auth 20).

| File | Assertions |
|---|---|
| `types.test.ts` | 8 |
| `routes.test.ts` | 9 |
| `delivery-states.test.ts` | 17 |
| `push-endpoint.test.ts` | 7 |
| `edge-mirror.test.ts` | 90 |
| `sw-routes.test.ts` | 6 |
| `src/app/api/notifications/track/route.test.ts` | 9 |
| `src/lib/notifications/fcm-adapter.test.ts` | 20 |
| `src/lib/notifications/sw-execution.test.ts` | 18 |
| `src/lib/notifications/push-endpoint-adversarial.test.ts` | 58 |
| `src/lib/notifications/timing-safe-auth.test.ts` | 20 |
| **Total** | **262** |

Each gate has caught a real defect — see §7.

### `types.test.ts` — 8 assertions

| Behaviour | Assertion |
|---|---|
| Canonical uppercasing | `"SECURITY"` and `"security"` both → `SECURITY` |
| Lowercase live aliases | `broadcast`→`BROADCAST`, `legal`→`POLICY_UPDATE` |
| Null / whitespace safety | `null`→`SYSTEM`, `"  like  "`→`LIKE` |
| Legacy types stay push-eligible | the two highest-volume live types must not lose push |
| Security is high priority + long TTL | `priority: "high"`, TTL > 1 day |
| Likes are short-lived | TTL ≤ 1 day |
| Unknown type is safe | canonical preserved, `preferenceKey: null`, **pushEligible true** |
| `legal` maps to its preference key | `legal_updates_push` |

> The "unknown type stays push-eligible" case is a deliberate product decision under test: a registry lag must not silently drop a new producer's pushes.

### `routes.test.ts` — 9 assertions

| Behaviour | Assertion |
|---|---|
| Allowlisted routes accepted | `/video/abc`, `/u/venu`, `/activity`, `/feed?product=p1` |
| **String-prefix lookalikes rejected** | `/video-evil` and `/feedX` are **not** `/video/` and `/feed` |
| Off-origin / scheme smuggling rejected | `//evil.com/...`, `https://evil.com/...`, `javascript:alert(1)`, `/\evil.com` |
| Traversal + junk rejected | `/video/../../etc`, `""`, `null`, `123` |
| Social routing | LIKE→`/video/`, FOLLOW→`/u/`, PRICE_DROP→`/product/` |
| Legacy lowercase routing | `legal`→`/legal/privacy`, `broadcast`→destination |
| Missing identifier falls back | LIKE with `{}` or `null` → `/activity` |
| Unsafe broadcast destination refused | `https://evil.com` and `/video-evil` → `/activity` |
| Identifier must be one safe segment | `../../etc`, `a/b` → `/activity` |

The `/video-evil` case is the whole reason prefixes carry a trailing slash. A naive `startsWith("/video/")` would pass `/video/abc` **and** accept `/video-evil` against a `/video` prefix.

### `delivery-states.test.ts` — 17 assertions

| Behaviour | Assertion |
|---|---|
| Happy path | `PENDING→PROCESSING→ACCEPTED` |
| Retry + lease recovery | `PROCESSING→RETRY_PENDING`, `RETRY_PENDING→PENDING`, **`PROCESSING→PENDING`** |
| Terminal states are terminal | `FAILED`, `SUPPRESSED`, `EXPIRED` cannot return to `PENDING`; **and no terminal state has any outgoing edge** |
| `ACCEPTED` cannot regress | `ACCEPTED→PROCESSING` is false |
| Terminal membership | exactly the four terminal states |
| **Terminal ⇒ no outgoing edge** | every state in `TERMINAL_DELIVERY_STATES` has *zero* outgoing transitions — the invariant that caught `ACCEPTED → EXPIRED` |
| **Non-terminal ⇒ can expire** | every non-terminal state can reach `EXPIRED` (the prose other half) |
| No self-loops | no state transitions to itself |
| Backoff grows, is capped | later attempts longer; never above 3600s |
| Backoff jitters | `random()=0` < `random()=1` (retries de-synchronise) |
| Backoff never zero | always > 0 |
| 404/410 invalidate the device | `{retryable:false, invalidateDevice:true}` |
| 429 + 5xx retry | `retryable:true` |
| Other 4xx terminal, device kept | 400/401 → `{retryable:false, invalidateDevice:false}` |
| 2xx terminal success | |
| **status `0` retries** | network-failure sentinel is transient, not terminal |
| Attempt ceiling | `MAX_DELIVERY_ATTEMPTS === 5`, matching the existing queue |

### `push-endpoint.test.ts` — 7 assertions

| Behaviour | Assertion |
|---|---|
| Real services accepted | FCM, Mozilla autopush, WNS (`wns2-par02p.…` regional), Apple |
| **Cloud metadata rejected** | `https://169.254.169.254/latest/meta-data/` → `ip_literal` |
| Other IP literals rejected | `127.0.0.1:8080`, `[::1]` |
| Arbitrary hosts rejected | `evil.com`, **`fcm.googleapis.com.evil.com`**, `internal.corp.local` |
| Non-https rejected | `http:`, `file:`, `gopher:` |
| Credentials rejected | `https://user:pass@fcm.googleapis.com/x` |
| Junk rejected | non-string, non-URL, over-long |

### `edge-mirror.test.ts` — 90 assertions

Runs **one shared fixture table through both implementations** and fails on any disagreement:

| Mirror pair | Cases |
|---|---|
| `buildNotificationRoute` vs `send-push/routes.ts` | 27 route cases |
| `isSafeInternalRoute` vs `send-push/urls.ts` | 16 candidates |
| `classifyProviderStatus` vs `send-push/delivery-states.ts` | 13 statuses |
| `normalizeNotificationType` vs `send-push/types.ts` | 27 raw types incl. null/blank/aliases |
| preference-key parity | every registered type, both directions |
| priority parity | every registered type |
| preference-key orphans | no edge key names an unregistered type |
| Same-origin guarantee | every emitted route starts with `/` and never `//` |

**This test has found two real defects.**

1. On its first run: the edge mirror classified status `0` (network failure) as retryable while the app copy classified it as terminal.
2. After being extended to cover the type tables: the sender's preference mapping lived **inline in `index.ts`**, where it could not be imported and therefore could not be tested at all, and had drifted — no type mapped to `platform_updates`, so the live "Platform updates" toggle did nothing. See §7.

A drift gate that has never caught anything is unproven. This one has caught two, and the second was confirmed by **mutation testing**: reverting the fix makes the gate fail with exactly the drifted keys.

### `sw-routes.test.ts` — 6 assertions

The **third** copy of the route allowlist lives in `public/sw.js` and is the one that actually decides where the user lands — the service worker re-validates at push *and* click time and falls back to `/activity`. Nothing covered it.

| Behaviour | Assertion |
|---|---|
| Array parses | non-empty, contains `/activity` and `/video/` |
| Boundary rule unchanged | `sw.js` still exact-matches `/` and uses `startsWith` otherwise — otherwise this test models the wrong thing |
| Registry coverage | every `ALLOWED_ROUTE_PREFIXES` entry is allowed |
| Emitted multi-segment routes | `/settings/billing`, `/settings/security`, `/legal/privacy` allowed |
| Restrictive | `/video-evil` and an unknown route are **not** allowed |
| No phantom route | `/notifications` absent, `/alerts` present |

**This test found a real defect on its first run:** `/pricing` was a legal registry route but missing from `sw.js`, so such a notification would have silently opened `/activity`.

### `src/app/api/notifications/track/route.test.ts` — 9 assertions

The route the service worker calls to record `shown`/`opened`/`clicked`. It had no tests, and one of its behaviours was wrong.

| Behaviour | Assertion |
|---|---|
| Unauthenticated | 401, and the RPC is never called |
| Malformed JSON | 400 |
| Missing `notificationId` | 400, no RPC call |
| Event type outside the allowlist | 400, no RPC call |
| Happy path | 200 `{ok:true}`, RPC called with the exact args |
| Over-long id | truncated to 64 chars before the RPC |
| **Missing notification row** | **404 — was 500** |
| **Another user's notification** | **identical 404 — no existence signal** |
| Genuine RPC failure | still 500 |

> The 404 case is not hypothetical. GF-04's like-dedupe **`DELETE`s** the superseded `Notification` row, so a push already in the tray can reference a row that no longer exists; the RPC then raises `Notification not found`. Reporting that as a server error logged a client-visible failure on ordinary traffic and buried real RPC breakage in the same bucket.
>
> The two 404 assertions exist because fixing the first one naively would have created an oracle: mapping only `not found` to 404 while `Forbidden` stayed 500 lets an authenticated caller distinguish "this id is real but not mine" from "no such id". Both conditions now answer one status and one message.

### `src/lib/notifications/fcm-adapter.test.ts` — 20 assertions

The FCM adapter (`supabase/functions/send-push/providers/fcm.ts`) is ~330 lines of deliberately dormant code. Before this file existed, **nothing executed it**: it had no test, and `edge-mirror.test.ts` imports only `routes.ts`, `urls.ts`, `delivery-states.ts` and `types.ts`. That is the identical profile to defects 17 and 18 — code that compiles, reads correctly, and has never run.

Running it was straightforwardly profitable: it found **two payload defects** (21 and 22) that would have failed iOS delivery outright on the day a Firebase project was configured, and they are defects no static gate could have seen, because they are wrong *values*, not wrong structure.

| Behaviour | Assertion |
|---|---|
| No config | `loadFcmConfig()` is `null`, `isFcmConfigured()` is `false`, never throws |
| Service-account JSON blob | parses; the literal `\n` a pasted secret carries is unescaped into real newlines |
| Partial JSON blob | does **not** count as configured (project id alone is not enough) |
| Discrete env vars | work, and require **all three** — one missing yields `null`, not a throw |
| Malformed JSON | does not throw into the send path |
| Top-level `notification` | **absent** — the OS and the app cannot both display |
| `data` | carries `notificationId`, `type`, `route`, `title`, `body`, `schemaVersion` |
| `android.ttl` | a `Duration` string ending in `s` |
| `android.priority` | maps `normal`→`normal` **and** `high`→`high` |
| `android.collapse_key` | forwarded, and unset when there is no collapse key |
| `aps` | requests `content-available: 1` (background delivery) |
| `apns-expiration` | a seconds string in the future |
| **`apns-priority`** | **`"5"` for `normal` and `"5"` for `high`** — see defect 21 |
| **`apns-push-type`** | **`"background"`**, matching the content-available payload — see defect 22 |
| `android.priority` after the fix | still carries the high-priority intent (not flattened as collateral) |
| **RS256 signature** | **verifies against the matching public key** — the only proof the PEM→DER→CryptoKey path is correct |
| JWT header | `alg: RS256`, `typ: JWT` |
| JWT claims | FCM scope, token endpoint as `aud`, `exp - iat === 3600` |
| base64url output | no padding, no `+` or `/` |
| Malformed PEM | rejects rather than silently signing nothing |

> **Two defects found here (21, 22).**
>
> 1. `apns-priority` was `"10"` whenever `priority === "high"`. Apple: *"It is an error to use this priority for a push notification that contains only the `content-available` key."* FCM's own REST reference says the same: *"When sending payloads containing only data fields to iOS devices, only normal priority (`apns-priority: 5`) is allowed."* Because the top-level `notification` block is deliberately omitted, **every** payload this adapter builds is data-only. The two `TYPE_PRIORITY: "high"` types are `SECURITY` and `ACCOUNT_UPDATE` — so the fix matters most for the two most security-critical notification types in the product, which are exactly the ones iOS would have rejected with `BadPriority`.
> 2. `apns-push-type` was never sent. It is required on watchOS 6+ and must agree with the payload; a `content-available` push with no alert is a `background` push.
>
> Both fixes are pinned by the two rows above, and the pin was **mutation-tested**: reverting either fix fails this gate (mutation A: `apns-priority 10`; mutation B: `apns-push-type` removed; mutation C: re-adding the top-level `notification` block). All three were caught, and `fcm.ts` was restored byte-identical each time.
>
> **A structural prerequisite came out of this too.** `env()` read `Deno.env` inside a `try`, so under the Node-based vitest runner it silently returned `""` for every name — which is *why* this module had no permanent gate: `loadFcmConfig()` could not be reached at all from `npm test`. `env()` now tries `Deno.env` first (production behaviour unchanged, confirmed by a Deno probe against the real runtime) and falls back to `process.env`. Without that fallback the configuration path — and therefore both defects — is invisible to CI.
>
> **What this file still does not prove:** that FCM or APNs *delivers*. That needs a real Firebase project, a real service account and a real device, none of which exist. Provider acceptance is not delivery, and delivery is not the user having read anything.

### `src/lib/notifications/sw-execution.test.ts` — 18 assertions

The fourth drift gate, and the one that closes the gap `sw-routes.test.ts` was honest about: it "**mirrors** the matching rule" and parses the `ALLOWED_ROUTES` array out of the source text, but it cannot *run* `isAllowedUrl`. That left the entire host branch — the fix for defect A — executed by nothing.

`isAllowedUrl` is the **final** gate on where a notification navigates: the service worker re-validates at both push and click time and falls back to `/activity` on anything it does not allow. A bug here is a silent mis-navigation with a valid fallback page, so nothing looks broken.

`public/sw.js` is a classic script, not a module, so it cannot be imported. It **is** evaluable: the test wraps the source verbatim in a `new Function("self", ...)` with a stub `self`, which runs its top-level statements (the `addEventListener` calls become no-ops) and returns the real `isAllowedUrl`. No browser, no network.

| Behaviour | Assertion |
|---|---|
| Load | the real worker evaluates and exposes a callable `isAllowedUrl` |
| **Defect A** | a `www.` URL is accepted from an **apex** worker — the exact regression |
| **Defect A** | an apex URL is accepted from a `www.` worker |
| **Defect A** | a mixed-case host still navigates (see the honesty note below) |
| Lookalikes | `getnayi.com.evil.com`, `evilgetnayi.com`, `www.getnayi.com.evil.com`, `notgetnayi.com`, `getnayi.com.co` — all rejected |
| Boundary | `getnayi.community` rejected: stripping `www.` is not substring matching |
| Protocol | `ftp:` and `javascript:` rejected |
| Protocol-relative | `//evil.com/video/abc` rejected (resolves cross-host) |
| Relative path | `/video/abc` accepted, resolved against the worker origin |
| Unparseable | `http://[` returns `false`, does **not** throw |
| Route boundary | `/` matches **exactly**; `/some-unlisted-page` refused |
| Route boundary | `/video-evil` and `/video-` refused — `/video/` needs its trailing slash |
| Registry | `/notifications` refused, `/alerts` accepted |
| Array agreement | every entry in the script's own `ALLOWED_ROUTES` is navigable, so the text-parsed array and the executing array cannot drift |

> **This gate was mutation-tested (5/5 caught), and one mutation improved the test itself.** Reverting the apex/www fix to the old `parsed.origin !== self.location.origin` comparison fails 3 assertions. Removing the `try`/`catch` fails 1. Dropping the protocol check fails 1. Turning `/` into a prefix match — which would defeat the allowlist wholesale — fails 3. Removing the `www.` strip entirely fails 3. `public/sw.js` was restored byte-identical after each run.
>
> The mutation run surfaced a **vacuous assertion in my own test**. The diagnostic printed `new URL("https://WWW.Getnayi.COM/x").hostname === "www.getnayi.com"`: WHATWG URL parsing already lowercases the host, so `parsed.hostname` is *always* lowercase by the time `sw.js` compares it, and the `.toLowerCase()` inside `normalize()` is defensive rather than load-bearing. The original assertion was titled "normalises case as well as the leading `www.`", which claimed credit for behaviour the runtime provides. It is retitled and annotated to assert the navigable **outcome** instead. This is the same class as the fixture-only drift gate recorded as defect 13 — a check that names a mechanism it does not actually exercise — found here by asking the mutation runner to print a diagnostic rather than only a pass/fail.

### `src/lib/notifications/push-endpoint-adversarial.test.ts` — 58 assertions

An adversarial gate for the **SSRF allowlist**, the only control stopping the sender from being turned into a request-forgery primitive: the Edge Function issues a server-side HTTP POST to whatever endpoint is stored in `push_subscriptions`, and the subscribe route is reachable by any authenticated user.

It existed already, with **7 assertions** — thin for a security control, and written by enumerating the cases the author had already thought of, which is precisely how a guard acquires a blind spot. This file attacks it instead: 33 malformed destinations (alternate address encodings, hostname-confusion forms around an *allowed* host, internal-service names, non-network schemes, control characters), 8 legitimate endpoints that must keep working, and the closed set of reason codes.

The allowlist *form* is what makes this tractable — a suffix match with a separator requirement, rather than a denylist of private ranges — so a new address space or a new encoding is refused by **not being an allowed host**. These assertions pin that property rather than the specific attacks.

> **The gate found two errors — both in the gate.** Two payloads were asserted to be refused and were not: `https://fcm.googleapis.com\@evil.com/x` and `https://@fcm.googleapis.com/x`. A diagnostic showed the URL parser resolves **both** to hostname `fcm.googleapis.com` (the `\` becomes a path separator; empty userinfo is dropped), so the request genuinely goes to the allowed host and `ok: true` is correct. My attacks were wrong about the mechanism, not the code. Both assertions were rewritten to pin the **resolved destination** — the property that actually matters, and the same value `fetch()` will use — with the contrast case included: `https://fcm.googleapis.com@evil.com/x` puts `evil.com` in the *host* position and is correctly refused as `has_credentials`.
>
> This is the third time in this work that writing a gate exposed a defect in the gate rather than the code, and the first time an assertion was simply **factually wrong about the runtime** rather than unreachable. It is recorded because a security gate that quietly asserts a false model is worse than one that is absent: the next reader would trust it.

**Mutation-tested 7/7.** Each of the six guard clauses was removed in turn (IP-literal, credentials, https-only, length ceiling, separator requirement, `includes()` instead of suffix match) — all caught — plus a seventh mutation making the allowlist require *all* suffixes, which trips the false-negative side and fails 11 assertions. A control that breaks delivery is an outage, not a control, so both directions are pinned. `push-endpoint.ts` was restored byte-identical after each run.

---

### `src/lib/notifications/timing-safe-auth.test.ts` — 20 assertions

Pins the sender's **authentication comparison** (defect 25), which was the one real security defect this work found in the sender itself.

`send-push/index.ts` authorises callers against two secrets: the project **service-role key**, and the rotating **dispatch secret** in `app_setting`. Both were compared with `===`, which short-circuits at the first differing byte — so the rejection time grows with the length of the correct prefix, and the secret can in principle be recovered one character at a time by measuring responses. The service-role key bypasses RLS entirely, and the function is reachable over HTTP, so this is the highest-value secret in the surface.

**This was a deviation from the repo's own convention, not a novel idea.** A constant-time compare already exists in roughly ten places here — `bunny-cleanup/index.ts` (a sibling Edge Function), `apps/admin/src/proxy.ts`, `apps/admin/src/lib/supabase/actions.ts`, the `src/app/api` MFA-ticket and webhook routes, and `totp.ts`, several carrying comments that name byte-by-byte probing explicitly. `send-push` was the outlier, and the most valuable target among them.

The fix extracts the comparison into `supabase/functions/send-push/timing-safe.ts`, which also makes the behaviour **reachable from `npm test`**: `index.ts` calls `serve()` and reads `Deno.env` at module scope, so no test can import it, and its auth path had never been executed by anything. This is the same extraction move that made `send-push/types.ts` testable earlier.

> **What this gate cannot do, stated plainly: it cannot measure timing.** A timing-side-channel assertion is inherently flaky and would not be trustworthy in CI. What it pins instead are the **structural** properties that make the constant-time behaviour true — that the accumulation loop runs the full length, that no early return depends on a matching prefix, and that the helper's body contains no `===` on its arguments. Those are precisely what a future refactor would break. Plus the behavioural contract: every single-character mutation of a secret is refused, a long shared prefix is refused, an empty configured secret **fails closed** (so `Bearer ` cannot authenticate when nothing is configured), and the raw secret without the scheme never passes.
>
> **Mutation-tested 5/5.** Reverting the loop to `===` (the original defect), replacing it with an early-return-on-first-mismatch implementation, dropping the empty-secret guard, accepting the raw secret without the scheme, and weakening the length check — all caught, with `timing-safe.ts` restored byte-identical after each. The mutation run is what proves the structural assertion is load-bearing rather than decorative.
>
> **A live equivalence check was run as well, then deleted.** `push_dispatch_secret` genuinely exists in production (one row, 64 characters) - it is the rotating secret the DB trigger and queue processor send - so a fail-closed guard that was subtly wrong would have broken the live dispatcher path. The real `isAuthorizedBearer` was run against the **real stored secret**: the correct token is accepted, a last-character mutation and a 32-character prefix are both rejected, the bare secret without the scheme is rejected, an empty secret fails closed, and a `null` header is rejected. The secret was never printed, logged or written; the check emitted booleans only, and the file was removed after running. It is recorded here rather than kept as a gate because a test that reads a production secret is not something CI should hold.

---

---

## 2. Migration validation

```bash
node scripts/dry-run-migrations.mjs \
  supabase/migrations/202610310001_notification_domain_extend.sql \
  supabase/migrations/202610310002_device_registrations.sql \
  supabase/migrations/202610310003_delivery_ledger.sql \
  supabase/migrations/202610310004_provider_config.sql \
  supabase/migrations/202610310005_push_queue_lease.sql \
  supabase/migrations/202610310006_rls_restrictive_and_sweep_scheduling.sql \
  supabase/migrations/202611010002_quiet_hours.sql \
  supabase/migrations/202611020001_like_aggregation.sql \
  supabase/migrations/202611020002_campaigns.sql
```

| Property | How it is proven |
|---|---|
| Apply order works | the set is executed in filename order in one transaction |
| Idempotence | the **entire set is applied a second time** in the same transaction |
| No side effects | the transaction is **unconditionally rolled back** |

The database was inspected afterwards and confirmed unchanged: `device_registrations` and `notification_deliveries` absent, `Notification."actorId"` and `push_delivery_queue.claim_token` absent, zero `fcm_enabled` rows.

> **Why cumulative rather than per-file.** The first version validated each file in isolation and reported a *false* failure — `0003` references the table created by `0002`. Validating in filename order is the correct model, because that is how the files are actually applied.

### What the dry-run does **not** prove

- **Runtime behaviour of function bodies.** Postgres validates `plpgsql` syntax but does not execute it, so a logic error inside `claim_notification_deliveries` would not surface. **This gap is now closed for the code in this slice** by the three behavioural validators below - they call the ledger RPCs, the device RPCs, and probe RLS as the real roles. It was the most productive gap in this work: defects 15, 17 and 18 all lived inside function bodies, and none was visible to the DDL dry-run.
- **RLS effectiveness.** That a policy exists is checked; that it denies the right role is not. **Closed for the two new tables** by `dry-run-rls-behaviour.mjs`, which also asserts the policy *form* - the only way to catch a permissive policy, since the row counts look identical either way (defect 16).
- **Grant correctness at call time.** Only that the grants are syntactically valid. **Partly closed**: `dry-run-device-rpc.mjs` asserts the `service_role`-only read path raises `42501` for `authenticated`, and `dry-run-rls-behaviour.mjs` exercises `anon` against both tables. Grants on the ledger RPCs are not individually probed.

### Behavioural validation of the ledger RPCs

```bash
node scripts/dry-run-ledger-behaviour.mjs
```

Applies the same five migrations, seeds its **own** `User`, `push_subscriptions` and `notification_deliveries` rows, and calls the real RPCs against real Postgres. Everything happens inside one transaction that is **always rolled back**; every row it needs is created inside it, so no existing row is read or modified.

| # | Assertion |
|---|---|
| 1 | `claim_notification_deliveries()` returns the seeded `PENDING` row |
| 2 | the claimed row is `PROCESSING` with a **live** lease, `attempts = 1`, and a claim token |
| 3 | an ack with the **wrong** token is rejected and changes nothing |
| 4 | an ack with the **correct** token reaches `ACCEPTED` and clears the claim |
| 5 | an ack with a `null` token works — the documented non-leased sender path |
| 6 | an expired lease is recovered by the next claim, incrementing attempts |
| 7 | **expiry never touches an `ACCEPTED` row** |
| 8 | re-claiming cannot exceed the 5-attempt ceiling |
| 9 | a terminal (`ACCEPTED`) delivery **refuses** a later `FAILED` ack and its state is unchanged |
| 10 | …and refuses a later `RETRY_PENDING` ack, so it cannot be resurrected for a retry |
| 11 | a non-terminal delivery still accepts a normal outcome |

25 assertions, all holding. Run it after any change to the ledger SQL or the state machine.

> **Why this was worth building.** The DDL validator had been green throughout, and it *cannot* have caught the `ACCEPTED -> EXPIRED` contradiction — that is a logic property of the transition table and the SQL sweep agreeing. Proving a migration *applies* and proving it *behaves* are different claims, and only the first was being made.

### Behavioural validation of the RLS deny policies

```bash
node scripts/dry-run-rls-behaviour.mjs
```

Applies the same five migrations, seeds both new tables, then switches to `anon` and `authenticated` and probes them. Its 8 checks assert the policies **deny**, and - separately - that they are declared `as restrictive`, read from `pg_policy.polpermissive`. Both halves are needed: all seven row-count checks passed identically while the policies were permissive, so the form assertion is the only thing that catches a regression from `restrictive` back to `permissive`.

> **Why this was worth building.** It found defect 16. The original policies were written `as permissive`, and a permissive `using (false)` is OR'd with every other permissive policy, so it denies nothing at all. They only appeared to work because Postgres denies by default when RLS is on and no permissive policy grants. Adding one ordinary permissive policy to either table later - the expected path, since these tables will need owner-scoped reads - would have silently exposed FCM tokens and per-device delivery history to the public `anon` key. A mutation test proves the gap: re-adding a permissive `using (true)` policy leaked every seeded row (`visible=1`) against the permissive form and leaked nothing against the restrictive one.

### Behavioural validation of the fan-out, its gates and its triggers

```bash
node scripts/dry-run-fanout-behaviour.mjs
```

Applies the same five migrations, seeds two users with web subscriptions and device rows, and then **calls the ledger's largest uncovered function** rather than reasoning about it. 15 assertions: the web fan-out creates exactly one row per active subscription; the FCM fan-out creates **no** row while `fcm_enabled` is `false` and exactly one for the **active** device only once it is `true`; re-running is idempotent; the return value counts all rows for the notification rather than the rows this call made; the fan-out is user-scoped; suppression moves only still-open rows and leaves an `ACCEPTED` one alone; the stats aggregate matches; both `touch_*_updated_at` triggers actually fire; and the fan-out is not callable by `authenticated`.

> **Why the trigger assertions had to be rewritten.** The first version compared `updated_at` before and after an UPDATE *inside the same transaction* and reported both triggers broken. They were fine: `now()` is **transaction-constant** in Postgres (it equals `transaction_timestamp()` and does not advance across `pg_sleep`), so the trigger's `updated_at = now()` sets the same value the row already had. The test asserts the trigger moved the column *off a value parked in the past* to the transaction clock, which can only happen if the trigger fired. A test that cannot fail is worse than no test, and this one could never have passed.

> **Mutation-tested.** Removing the `fcm_enabled` gate makes 3 assertions fail, including the fail-closed one. Removing `on conflict (idempotency_key) do nothing` makes 6 fail, naming `idx_notification_deliveries_idem`. Both mutations were applied to the SQL in memory, run, and the file restored byte-identical.

---

### Behavioural validation of the device RPCs

```bash
node scripts/dry-run-device-rpc.mjs
```

Applies the same five migrations, seeds two `User` rows, then calls `upsert_device_registration`, `revoke_device_registration` and `revoke_all_device_registrations` **as `authenticated`**, with `request.jwt.claims` set the way PostgREST sets it so `auth.uid()` resolves. 19 checks: the RPCs resolve their dependencies and insert; ownership comes from `auth.uid()` and never a client-supplied id; the token is stored with a SHA-256 hash; the same session still cannot `SELECT` the table directly; re-registration refreshes one row; a different user cannot revoke someone else's device; the owner can, and the raw token is blanked; `revoke_all` is owner-scoped; and the `service_role`-only read path raises `42501` for `authenticated`. Seven further checks execute the two provider-side functions: `get_user_device_registrations` returns only the caller-requested user's active devices, never a revoked or blanked one, and **never leaks a row whose token has been emptied**; `mark_device_registration_expired` revokes and blanks the token while **retaining `token_hash`** (identity survives, secret does not), is idempotent under repeated provider reports, stops the device being offered afterwards, and is refused with `42501` to `authenticated`.

> **Why this was worth building.** It found defects 17 and 18. `upsert_device_registration` could never have worked: `digest()` lives in the `extensions` schema and the function pinned `set search_path to 'public'`, so the call failed with `42883`. Separately, all three revocation paths blank the token with `token = ''` while the table's CHECK required at least 16 characters, so **every revocation raised `23514`** - sign-out and account-switch would have been broken. Both defects are invisible to the DDL validator, which applies the migration successfully because **creating** a function does not **run** it. Two mutations confirm the gate: reverting the search path produces seven attributed failures naming `42883`, and restoring the strict CHECK produces two naming `device_registrations_token_len`.

---

### Behavioural validation of provider configuration and the queue sweep

```bash
node scripts/dry-run-provider-config.mjs
```

Applies the same five migrations and executes the last two function bodies no gate had ever run. 17 assertions across two very different contracts.

**`notification_configuration_health` — a security contract.** Its entire documented purpose is "booleans only, never key material". That is only testable by putting unmistakable **sentinel secrets** into `app_setting` for all four keys and then scanning the **whole serialised payload** for them. Scanning named fields would pass while a future edit added an extra field carrying a value; scanning the raw string cannot. The check asserts zero sentinels across 316 characters of output, that `dispatchSecretConfigured` is a `boolean`, that an **empty-string** setting counts as *not* configured (rather than as present), and that the counts are integers. Mutation A adds a `'leaked'` field carrying `vapid_public_key` and the scan fails naming exactly that key.

**`expire_stale_push_queue` — a destructive sweep.** It settles queue rows as `dead`, so over-reach is the danger: killing a row that is still useful, too young, or has attempts left. Each is a separate assertion, seeded with a row that differs in exactly one dimension. Two mutations confirm it: dropping `attempts >= 5` kills a row with attempts remaining, and dropping the age predicate kills a 1-hour-old row.

---


## 3. Edge Function verification

```bash
cd supabase/functions/send-push
npx --yes deno@2.9.6 check index.ts
```

Exit 0. This proves the module graph resolves (`./urls.ts`, `./routes.ts`, `./types.ts`, `./delivery-states.ts`, `./providers/fcm.ts`) and the types are consistent — including that the `web-push` and `@supabase/supabase-js` remote imports resolve.

**Not covered:** the function is never *executed* by the suite. Its logic is exercised only insofar as it is mirrored into tested modules. In particular the `fcm_enabled` gate added to the sender is **not** unit-tested — the preference/priority *tables* are drift-tested via `send-push/types.ts`, but "does the sender consult `app_setting` at send time" is only verifiable by running the function. Step 5 below is that check.

---

## 4. Manual verification required before any delivery claim

### Web Push (regression — the live path)

| # | Step | Expected |
|---|---|---|
| 1 | Trigger one real notification to your own account | appears in the in-app centre |
| 2 | Inspect `push_delivery_queue` | `sent`, not stuck `pending`, not `failed` |
| 3 | Tap the notification | **opens the specific video/profile** |
| 4 | Repeat with the PWA installed on the **apex** domain | still opens the target, not `/activity` |
| 5 | Check `notification_events` | a `sent` row with `channel='web'` |

Step 4 is the apex/www defect. The fallback is a *valid* page, so a regression here is silent — it must be checked explicitly.

### Native FCM — **blocked, cannot be verified**

Requires, in order:

1. A React Native / Expo project (**does not exist**)
2. EAS development build (**Expo Go cannot load RN Firebase native modules**)
3. A Firebase project + service account (**does not exist**)
4. A physical device registration
5. Secrets configured on the Edge Function
6. `app_setting.fcm_enabled = 'true'` — the sender reads this on every invocation and skips the native leg otherwise, so credentials alone are not enough

Until all six exist, **no claim about native delivery is supportable**. Specifically:

- FCM HTTP 200 **≠** a notification displayed on a device.
- A row in `notification_deliveries` with `state='ACCEPTED'` **≠** a human saw it. `ACCEPTED` means the provider took the message.
- Do not report native push as working, tested, or verified.

**The switch's enforcement can be checked without a device.** Once the migrations are applied and any account has a `device_registrations` row, set `fcm_enabled` to `'false'` and send a notification to that account: the queue row should settle as `skipped` / `fcm_disabled`, and no FCM ledger row or `fcm_not_configured` outcome should appear. That confirms the gate is *enforced* rather than merely *reported* — which is precisely what was broken. (This needs steps 1–6 for a real device, but only the migrations plus a seeded row for the enforcement check itself.)

---

## 5. Coverage gaps, stated plainly

| Gap | Why | Risk |
|---|---|---|
| Function bodies not executed | no integration harness; dry-run rolls back | a logic bug inside a new RPC would ship. **Mostly closed** for the new code: of the 15 functions the five migrations create, **all 15 now have had their bodies executed** against a real database - 13 called directly by name (`claim_notification_deliveries`, `complete_notification_delivery`, `expire_stale_notification_deliveries`, `notification_delivery_stats`, `ensure_notification_deliveries`, `suppress_notification_deliveries`, `upsert_device_registration`, `revoke_device_registration`, `revoke_all_device_registrations`, `get_user_device_registrations`, `mark_device_registration_expired`, `notification_configuration_health`, `expire_stale_push_queue`) and both `touch_*_updated_at` trigger functions fired by real UPDATEs in `dry-run-fanout-behaviour.mjs`. **This row is now closed.** Running these last four is what produced defect 20 (the queue sweep is unreachable) and confirmed the config-health no-secret contract. |
| RLS not behaviourally tested | needs authenticated-role integration tests | a policy could deny wrongly. **Closed for the two new tables**: `dry-run-rls-behaviour.mjs` switches to `anon`/`authenticated` and probes both, and asserts the policy *form*. That is how defect 16 was found. The **10 pre-existing** tables with permissive deny policies remain untested and unfixed. |
| Ledger lease path unused | no worker opts in yet | dormant code could rot |
| Fan-out idempotence not run live | requires applied schema | unique index is the real guard. **Closed**: `dry-run-fanout-behaviour.mjs` calls `ensure_notification_deliveries` three times against the same notification and asserts the row count stays at 3. Removing the `on conflict (idempotency_key) do nothing` clause makes it fail with `23505` naming `idx_notification_deliveries_idem`. |
| Native *adapter* now exercised | was "entirely unexercised" | **Narrowed.** `fcm-adapter.test.ts` runs config parsing, payload shape, the APNs header contract and the full RS256 signing path (signature verified against the matching public key) in `npm test` — which is how defects 21 and 22 surfaced. What remains unexercised is anything requiring a real Firebase project, a service account or a device. |
| Native *delivery* entirely unverified | no device, no credentials | **the largest gap in this work**, and unchanged by the above |
| `Notification` producer integration | producers are untouched | low — no producer was modified |
| No browser E2E for the deep link | manual step 4 instead | a regression is silent by design |

---

## 6. Full gate (before sign-off)

```bash
npm run typecheck          # exit 0
npm run lint               # 0 errors
npm test                   # root + apps/admin suites
npm run verify:css         # structural CSS gate
npm run verify:illustrations
npm run verify:tokens      # tokens.css + no raw hex/brand colour drift
npm run verify:crons       # cron plan matches the Vercel plan (hobby)
npm run verify:lib-fork    # 0 drifted
node scripts/dry-run-migrations.mjs <9 files 0001-0006 + quiet_hours + aggregation + campaigns>    # DDL applies twice (18 PASS), rolled back
node scripts/dry-run-ledger-behaviour.mjs              # 25 assertions against real Postgres
node scripts/dry-run-fanout-behaviour.mjs              # 15 assertions: the fan-out, its gates and triggers
node scripts/dry-run-rls-behaviour.mjs                 # 8 checks: RLS deny-all + policy FORM
node scripts/dry-run-device-rpc.mjs                    # 19 checks: RPCs + provider reads/writes as the real role
node scripts/dry-run-provider-config.mjs               # 17 assertions: config health (no secret leak) + the queue sweep
```

All five behavioural scripts apply migrations `0001`–`0005` inside their own rolled-back
transaction; only `dry-run-migrations.mjs` takes the full set including `0006` and the follow-ups.

`npm run test:visual` is required only for rendering changes. This work changes no UI: the edits are to `src/lib`, `supabase/functions`, `src/app/api/push/subscribe/route.ts` (a server route), and `public/sw.js` (a service worker, not React). None of them affect a rendered route, so no snapshot should change — and if one does, that is a finding, not a baseline to update.

---

## 7. Defects the gates actually caught

Recorded because a gate that has never caught anything is unproven, and a passing suite is only meaningful if it can be shown to fail.

| № | Gate | Defect | Consequence if shipped |
|---|---|---|---|
| 1 | `edge-mirror.test.ts` | status `0` (network failure) classified `retryable` in the edge copy, terminal in the app copy | a transient network blip recorded as a permanent delivery failure |
| 2 | `sw-routes.test.ts` | `/pricing` in the registry but absent from `public/sw.js` | notification opens `/activity` instead of `/pricing` |
| 3 | `dry-run-migrations.mjs` | per-file validation reported a false failure (`0003` depends on `0002`) | the validator itself was wrong — fixed by validating cumulatively in apply order |
| 4 | `dry-run-migrations.mjs` | `notification_delivery_stats` used `count(*) over ()` inside `GROUP BY` | invalid SQL, discovered during a manual production edit |
| 5 | design review | `complete_notification_delivery` used `claim_token = NULL` | matches nothing in SQL — every non-leased ack silently no-ops |
| 6 | design review | FCM emitted one `sent` event per device, labelling `ios` as `android` | analytics metric multiplied by device count; wrong channel value |
| 7 | `edge-mirror.test.ts` (extended) | the sender's preference/priority tables were inline in `index.ts` — unimportable, so untestable — and had drifted: **no type mapped to `platform_updates`**, `ACCOUNT_UPDATE` was not mapped to `security_alerts`, `REPLY` was unmapped | the live **"Platform updates"** toggle in Settings changed nothing; `broadcast` (45/140 production rows) ignored it. Disabling "Security alerts" still delivered account updates. |
| 8 | route review | `POST /api/notifications/track` returned 500 for `Notification not found` | GF-04's like-dedupe deletes the superseded row, so every stale tray notification produced a client-visible 500 — and genuine RPC failures hid in the same bucket |
| 9 | route review | `push/preferences` GET omitted `no-store` | per-user preferences were cacheable, unlike all three sibling private GETs |
| 10 | doc review | PATCH comment claimed `Notification.id` is a `uuid` column | false — it is `text`. A correct guard was justified by a false premise. |
| 11 | route/sender review | `app_setting.fcm_enabled` was read **only** by `notification_configuration_health()`, which reports it. Nothing gated FCM dispatch on it — only env credentials did. | the documented "turn native push off without a redeploy" switch **did nothing**; the only working lever was deleting the service-account secrets. Queue rows for a switched-off native-only user were settled as `no_subscriptions`, making the switch's effect invisible. Same defect class as the preference drift. |
| 12 | self-review of the diff | **five edited files were silently converted from LF to CRLF** by the editing tooling (the repo stores LF; `core.autocrlf=false`), turning a 22-line change to `public/sw.js` into a **982-line** one | reviewable diffs became unreviewable, and a real change could hide inside line-ending noise. Caught by comparing `git diff --numstat` against `--ignore-all-space` — the cheap check that makes EOL churn visible. All five restored to LF; the change set is now LF-clean. |
| 13 | mutation-testing `edge-mirror.test.ts` | its route allowlist check was a **differential test over 15 hardcoded fixture paths**, so it could not observe the allowlist *arrays* themselves. Appending an edge-only prefix left **every notification test passing** (all 132 that existed at the time; the suite is 146 today). | the "drift gate" could not detect drift in the very arrays it exists to compare: two allowlists could silently diverge, so a route emitted by one and rejected by the other would open `/activity` instead of the target. Closed by asserting the arrays are entry-for-entry identical; the new assertion fails on the injected prefix. |
| 14 | behavioural validation of the ledger RPCs (new script) | `DELIVERY_STATES` / `TERMINAL_DELIVERY_STATES` and the `TRANSITIONS` table are two representations of one rule and **nothing compared them**. `ACCEPTED` was in the terminal list yet the table gave it an outgoing edge to `EXPIRED`, contradicting both the module's own prose ("any **non-terminal** state may become EXPIRED") and the SQL expiry sweep — which filters to `PENDING/RETRY_PENDING/PROCESSING` and never touches an accepted row. | a **false state machine**: the documented model said an accepted delivery could expire, which it cannot. No live impact (`canTransition` has no production caller today), but it is precisely the doc-vs-code divergence that becomes a real bug the moment a worker starts using the table. Table corrected; three invariants added, each naming `ACCEPTED` when the defect is reintroduced. |
| 15 | probing `complete_notification_delivery` in the live database (new assertions) | the function had **only a claim-token check and no state guard**, so any later ack overwrote a terminal row. Proven by driving a row to `ACCEPTED` and then acking `RETRY_PENDING` and `FAILED` down the same null-token path the sender uses — both returned `true` and **did** move the state. | this one is on the **production data path**, unlike the row above. The reachable case is the concurrency already recorded as Defect C: the INSERT trigger dispatches immediately while the cron processor picks up the same still-pending row, so two invocations can run for one notification — one records `ACCEPTED`, the other a transient failure, and the second overwrote the first. (A *sequential* retry after success is not reachable: the queue row is marked `sent`.) Fixed with a state guard; 6 assertions added, 4 of which fail when the guard is removed. |
| 16 | behavioural validation of the RLS deny policies (new script) | the new tables carried `permissive` deny policies. A **permissive** `using (false)` policy is OR'd together with every other permissive policy, so it contributes nothing: `false OR true` is still true. Proven against a real database — shipped form plus an added permissive `using (true)` policy exposed every row; the same policy against a **restrictive** deny form did not. | the table was protected *only* by RLS being enabled with no permissive policy — i.e. by Postgres's default-deny, not by the policy that was written to protect it. The moment anyone adds a legitimate permissive policy to either table (the expected future path, since these tables will need owner-scoped reads), the deny policy would silently stop denying and the FCM tokens and per-device history would become readable with the public anon key. Same defect class as the three drifts above: a control that exists but does not do what its name says. Both policies reformulated as `restrictive`; a new assertion checks the *form*, since every row-count check passed identically in both forms. |
| 17 | calling the device RPCs as `authenticated` (`dry-run-device-rpc.mjs`, new) | `digest()` lives in the **`extensions`** schema (pgcrypto); `encode()` is in `pg_catalog` and `gen_random_uuid()` is in both. `upsert_device_registration` and `revoke_device_registration` pinned `set search_path to 'public'`, so their unqualified `encode(digest(...))` call could not resolve. Proven by calling the RPCs as `authenticated`: **`42883: function digest(text, unknown) does not exist`**. | **device registration would have failed for every real user, on every platform** — the entire native funnel, dead on arrival, with nothing in the DDL dry-run or any test suite to show it: creating a function never executes its body, so a broken body is invisible until it is called. Fixed by adding `'extensions'` to those two functions' `search_path`. Neither needs it for `gen_random_uuid`, which resolves from `pg_catalog`. |
| 18 | calling the revoke RPCs as `authenticated` (same script) | all three revocation paths (`revoke_device_registration`, `revoke_all_device_registrations`, `mark_device_registration_expired`) deliberately blank the raw token with `token = ''`, but the table's `device_registrations_token_len` CHECK required `char_length(token) between 16 and 4096`. Proven by calling them: **`23514: violates check constraint "device_registrations_token_len"`**. | **every revocation failed.** Sign-out and account-switch — the two paths these RPCs exist for — would raise, and a revoked device would keep receiving pushes. The CHECK and the documented behaviour contradicted each other, and only invoking the function could show it. Fixed by allowing the empty string (`token = '' or char_length(token) between 16 and 4096`), which is safe because the provider read filters to `revoked_at is null and status = 'active'` and the sender additionally drops empty tokens — so a blanked token is never sent. Re-asserted via `drop constraint` / `add constraint` so an already-applied database converges on re-apply (the inline definition only takes effect on a fresh `create table if not exists`). |
| 19 | behavioural validation of the fan-out and its triggers (`dry-run-fanout-behaviour.mjs`, new) | the first version of the trigger assertions compared `updated_at` before and after an UPDATE **within one transaction** and reported both `touch_*_updated_at` triggers broken. The triggers were correct: `now()` is **transaction-constant** in Postgres (equal to `transaction_timestamp()`, and provably not advancing across `pg_sleep` inside a transaction), so the trigger's `updated_at = now()` re-wrote the value the row already held. | **a test that can never pass**, which is worse than no test: it would have been "fixed" by deleting it, losing real coverage of both triggers, and it reported a false failure against correct code. Rewritten to park `updated_at` in the past and assert the trigger pulls it forward to the transaction clock - which can only happen if the trigger actually fired. This is the *same class* as the fixture-only drift gate above: a gate whose failure condition cannot be reached proves nothing. The fan-out itself was **verified correct** by this script, not corrected by it. |
| 20 | executing the last two function bodies (`dry-run-provider-config.mjs`, new) | `expire_stale_push_queue` requires **both** `attempts >= 5` **and** age > 72h, but nothing can produce such a row: `process_push_queue` sets `status='failed'` the moment `attempts + 1 >= 5`, and the Edge Function's retry path writes `status='pending'` **without touching `attempts`** and only against `.eq('status','pending')`. Every route a row can travel exits at `failed`. Verified live: `push_delivery_queue` holds only `sent`/`skipped`, and no row has ever had `attempts >= 5`. | **the sweep is dead code** - it can never settle anything, so a genuinely exhausted queue row would sit `pending` forever and be retried indefinitely by `process_push_queue`, which has no maximum age at all. The **message-age ceiling described in the migration header is therefore not implemented by any live path.** The ledger's equivalent (`expire_stale_notification_deliveries`) is **age-only** and *is* reachable - the two did not actually mirror each other despite the migration claiming they do. The function is not wrong: it works correctly and is mutation-tested. What was wrong was the doc's claim that it closes the ceiling. |
| 21 | executing the FCM adapter (`fcm-adapter.test.ts`, new permanent gate) | `apns-priority` was `"10"` whenever `priority === "high"`. **Apple:** *"It is an error to use this priority for a push notification that contains only the `content-available` key."* **FCM REST:** *"When sending payloads containing only data fields to iOS devices, only normal priority (`\"apns-priority\": \"5\"`) is allowed."* The adapter omits the top-level `notification` block by design, so **every** payload it builds is data-only. | `BadPriority` on iOS: the push is rejected outright. The blast radius is the worst possible one - the only two `TYPE_PRIORITY: "high"` types are `SECURITY` and `ACCOUNT_UPDATE`, so the two most security-critical notifications in the product were exactly the ones that would have failed. Dormant today (no Firebase project), which is *why* it survived review and typecheck: it is a wrong **value**, not a wrong structure, so nothing static can see it. Fixed to `"5"` unconditionally, with the high-priority intent carried by `android.priority` instead; three assertions pin it and all three fail on revert. |
| 22 | executing the FCM adapter (same gate) | `apns-push-type` was never sent at all. It is required on watchOS 6+ (Apple: `MissingPushType`) and must agree with the payload; a `content-available` push carrying no alert is a `background` push. | same class as the row above, and it would have failed on the same day: a second independent reason iOS delivery could have been rejected the moment native push was switched on. Fixed to `"background"`; one assertion pins it and fails on removal. |
| 23 | executing `public/sw.js` (`sw-execution.test.ts`, new) | the worker's `isAllowedUrl` had **never been executed by anything** - `sw-routes.test.ts` parses the `ALLOWED_ROUTES` array and *mirrors* the matching rule (its own header says so), so the host branch, the protocol check, the try/catch and the `www.` strip were all unexecuted. `sw.js` is a classic script, so it cannot be imported; it can be **evaluated** inside `new Function("self", ...)` with a stub `self`. | not a live defect but a live **blind spot**: this is the FINAL gate on where a notification navigates, and a bug in it mis-navigates silently to a valid fallback page. The apex/www fix (Defect A) is *in* this function, so the single most user-visible fix in this work was itself covered only by a mirror. Now executed; 5 mutations caught, and the run exposed a vacuous assertion **in my own new test** (see below). |
| 24 | adversarially attacking the SSRF allowlist (`push-endpoint-adversarial.test.ts`, new) | the guard had **7 assertions**, all enumerating cases its author had already considered. Attacking it instead - 33 malformed destinations and 8 real services - found **two factually wrong assertions, both in the new gate rather than the code**: `https://fcm.googleapis.com\\@evil.com/x` and `https://@fcm.googleapis.com/x` were asserted to be refused, but both resolve to hostname `fcm.googleapis.com` (the `\\` becomes a path separator; empty userinfo is dropped), so accepting them is correct. | the control itself was sound, as the mutation run confirms (7/7 caught). What was defective was the **model**: two attacks that do not attack anything. A security gate quietly asserting a false mechanism is worse than no gate, because the next reader trusts it. Rewritten to pin the resolved destination - the value `fetch()` actually uses - with the genuine contrast case (`https://fcm.googleapis.com@evil.com/x`, host `evil.com`) asserted as `has_credentials`. |
| 25 | reviewing the sender's auth path (`timing-safe-auth.test.ts`, new) | `send-push/index.ts` compared the **service-role key** and the rotating **dispatch secret** with `===`. That short-circuits at the first differing byte, so rejection time grows with the length of the correct prefix - a byte-by-byte oracle for a secret that bypasses RLS entirely, reachable by any HTTP client. The repo already uses a constant-time compare in ~10 places (`bunny-cleanup`, the admin proxy + Actions, the MFA-ticket and webhook routes, `totp.ts`), several with comments naming this exact risk. | not exploitable in a lab, but a genuine side channel on the highest-value secret in the surface, and a **deviation from the codebase's own stated convention** - which is how it survived: every reviewer who saw `===` had no reason to expect a pattern they would have recognised elsewhere was missing here. Fixed by extracting `timing-safe.ts` and routing both comparisons through it; the extraction is also what makes the auth path testable at all, since `index.ts` cannot be imported. |
Twenty-five defects are recorded above, in three honest categories: defects in shipped code or SQL, defects in a gate of my own, and coverage gaps - with the newest entries in the last two, where writing a gate has now three times found the gate itself wanting. The exact split matters less than the pattern — every row was found by a gate that was written, extended, or deliberately broken, and none by inspection alone. They were not found by inspection: most surfaced *because* a gate was written or extended, which is the argument for writing them. Six are worth naming explicitly, because they share a root cause that is easy to repeat:

- **The unexecuted function body (and, now, the unexecuted module)** — the sharpest class here, and the one the seven newest defects belong to. `digest()`'s missing schema and the token-length contradiction are both invisible to every static check: the DDL validator applies the migration successfully, because **creating** a function does not **run** it. Two of this work's three worst outcomes (a dead native funnel, and broken sign-out) existed only inside function bodies, and were found only by calling the functions as the role that calls them in production. The same shape appears in TypeScript: the FCM adapter was dormant, unimported by the drift gate, and had no test, so **nothing had ever built one of its payloads**. Two wrong APNs header values (21, 22) survived review, typecheck and every gate for that reason alone — a wrong value is not a wrong structure. The remedy is the same in both cases: execute it, offline, and pin what it produces.
- **The preference-map drift** — a type→toggle mapping that lived in two places, one of them unimportable, so nothing could compare them. The user-visible result was a Settings switch that did nothing.
- **The `fcm_enabled` drift** — a stored switch that was *reported* by a health function but *consulted* by no code path, so "turn native push off" did nothing either.
- **The permissive "deny" policy** — a control whose *name* promised denial and whose *type* made it powerless. Verified to fail open; the same latent weakness is present on **10 pre-existing production tables**.
- **The LF→CRLF conversion** — a mechanical side effect that did not change behaviour at all, which is precisely why it was dangerous: it buried a real 22-line change inside 982 lines of noise.
- **The fixture-only drift gate** — a test that *called itself* the drift gate for the Edge mirror, but compared 15 hardcoded paths instead of the allowlist arrays. Two arrays could diverge with every test green.

The first two are both **a value the system presents as authoritative that no code reads**. The fix in each case was to make the read real and then make it observable (drift test; `fcm_disabled` queue outcome). The second was found only by asking, of a flag I had written myself, "what actually reads this?" — a question worth asking of every flag before shipping it. The third was found by asking a different question of the diff: "why is this number so big?" The fourth was found by asking it of a *test*: "would this actually fail if the thing it guards were broken?" — answered by deliberately breaking it.

The fourteenth is the same question asked of a *model* rather than a gate: "do these two representations of the same rule actually agree?" `ACCEPTED` was terminal in one list and non-terminal in the other, and nothing in the codebase would ever have noticed.

The fifteenth is where that question stopped being academic. Having found that the *TypeScript* model contradicted itself, the obvious next question was whether the **SQL** — the copy that actually runs — agreed with either of them. It did not: `complete_notification_delivery()` had only a claim-token check and no state guard, so the state simply depended on whichever ack arrived last. Proving it took one query against the real database: drive a row to `ACCEPTED`, ack `RETRY_PENDING` down the same null-token path the sender uses, and watch it move. Unlike the fourteenth, this one sits on the production data path — reachable through the concurrency already recorded as Defect C, where the trigger and the cron processor can both run the sender for one still-pending notification, and the loser of the race overwrites the winner's `ACCEPTED`.

I should be precise about the boundary, because it would be easy to overstate: a plain *sequential* retry after a clean success is **not** reachable — the sender marks the queue row `sent`, and the processor only selects `pending`. The defect needs the overlap. That is a narrower claim than "the queue retries and clobbers it," and it is the one the code supports.

That pair is the honest lesson here. A test suite can be entirely green, and a state machine can be documented in three places, while the function that actually runs enforces none of it. The DDL validator was green throughout and *cannot* see this — it proves migrations parse, not what they do. Only executing the function against a real database found it, and only mutation-testing the new guard proved the assertions would catch a regression.

The preference-drift fix was confirmed by **mutation testing**: reverting it makes the gate fail with exactly the three drifted keys. The same technique exposed the thirteenth defect (an edge-only prefix passed every test that existed at the time and names the prefix after the fix), the fourteenth (restoring `ACCEPTED → EXPIRED` makes the new invariant name `ACCEPTED`), and the fifteenth (removing the state guard fails 4 assertions and names the exact overwrite).

The twenty-third is that same question aimed at the newest gate, and it is the most awkward one to record because the defect was **mine, introduced the same hour**. Executing the real service worker was the right move - it closed a genuine blind spot where the apex/www fix was covered only by a mirror. But the mutation runner printed a diagnostic that exposed one of the new assertions as **vacuous**: it claimed `sw.js` “normalises case”, when `new URL()` lowercases the hostname before `sw.js` ever sees it, so the assertion passed for a reason unrelated to the code under test. That is precisely the class recorded as defect 13 (the fixture-only drift gate) and defect 19 (the trigger test that could never pass) - a test named after a mechanism it does not exercise. It is retitled to assert the navigable outcome and annotated with what is actually load-bearing (the `www.` strip, which mutation E proves is exercised). The general lesson, now demonstrated four times in one work: **ask the gate how it would fail, not whether it passes** - and make the mutation runner print diagnostics, not just a verdict, because a bare pass/fail would have hidden this.
