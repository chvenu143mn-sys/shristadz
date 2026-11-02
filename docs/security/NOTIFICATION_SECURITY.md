# NOTIFICATION SECURITY — Getnayi

## Notification System

The notification system consists of:
1. In-app notifications stored in a `Notification` table
2. Push notifications via Web Push (VAPID)
3. Service worker for push delivery

## Security Controls

### Authentication
- `/api/push/subscribe` requires authenticated user
- Subscription stored under `auth.uid()`
- No user can subscribe another user
- `/api/push/unsubscribe` requires authenticated user

### Push Subscription Validation
**Status: HARDENED (2026-10-31)**

Checks in `src/app/api/push/subscribe/route.ts`:
- Rate limit: 20 requests per 60 seconds per IP
- Auth required: `supabase.auth.getUser()`
- Field presence: endpoint, p256dh, auth
- Endpoint length: max 2048 chars
- **Endpoint allowlist** (see finding 1 below)
- p256dh/auth base64url format + length validation

### Push Endpoint Allowlist (SSRF control)
The sender is a server-side process that issues an HTTP POST to the stored
endpoint, which makes `endpoint` an **SSRF sink**. `validatePushEndpoint()` in
`src/lib/notifications/push-endpoint.ts` is therefore an allowlist of the four
real browser push services:

| Service | Host suffix | Browsers |
|---|---|---|
| FCM | `fcm.googleapis.com` | Chrome, Brave, Opera, legacy Edge |
| Mozilla autopush | `push.services.mozilla.com` | Firefox |
| WNS | `notify.windows.com` | Edge (current) |
| Apple | `push.apple.com`, `push.apple.com.cn` | Safari (macOS / iOS 16.4+) |

Rejected: non-https, IP literals (IPv4 and IPv6), embedded credentials,
over-long values, and any host outside the allowlist. Matching is
suffix-based with a separator requirement, so `fcm.googleapis.com.evil.com`
does not match.

An **allowlist** is used rather than a denylist of private ranges because a
denylist loses to any new internal address space. Verified against live data
before shipping: all 10 production subscriptions resolve to
`fcm.googleapis.com`, so the allowlist matches real traffic rather than an
assumption.

### Push Notification Storage
- `upsert_push_subscription` RPC stores subscription
- `get_my_notification_preferences` / `set_my_notification_preferences` for prefs
- RLS policy: user can only access their own subscriptions

### VAPID Security
- Public key: `NEXT_PUBLIC_VAPID_PUBLIC_KEY` — safe to expose
- Private key: `VAPID_PRIVATE_KEY` — env var, server-side only
- Subject: `VAPID_SUBJECT` — typically `mailto:` URL

### Notification Content Security
- Notifications deep-link to authorized routes
- Lock-screen notifications should not expose private data
- Service worker validates push events before display

## Vulnerabilities

### 1. Push Subscription Endpoint Not Validated — **FIXED 2026-10-31**

- **Was:** endpoint URL stored as-is from the client; the route only required a
  parseable https URL.
- **Severity was mis-rated as LOW. It is an SSRF primitive.** The Edge Function
  issues a server-side POST to whatever value is stored here, so an
  authenticated attacker could persist `https://169.254.169.254/latest/meta-data/…`
  (cloud instance metadata) or an internal host and have the sender fetch it on
  their behalf, with success/timing observable through delivery state.
- **Fix:** allowlist of real browser push services (`validatePushEndpoint`),
  rejecting IP literals, non-https, embedded credentials and unknown hosts.
- **Test:** `src/lib/notifications/push-endpoint.test.ts` covers the
  metadata-IP case, lookalike host, credentials, scheme smuggling and length.

### 2. Key Format Not Validated — **FIXED**

- p256dh/auth are now validated as base64url with length bounds before the RPC
  call, so malformed blobs cannot be persisted through this endpoint.

### 3. Cross-app mirror drift (new, 2026-10-31)

- The Edge Function cannot import from `src/` (tsconfig excludes
  `supabase/functions`; Deno deploys only its own directory), so the deep-link
  resolver, provider-status classifier and type/preference tables exist as
  **mirrored copies**. Silent drift would change behaviour between the API and
  the sender.
- **Control:** `src/lib/notifications/edge-mirror.test.ts` runs one shared
  fixture table through both copies and fails on any disagreement. It has caught
  **two** real divergences: status `0` classified differently on its first run,
  and — after being extended to the type tables — a preference mapping that had
  drifted far enough to make the "Platform updates" toggle inert.
- The drift that mattered most had been **invisible to every gate** because the
  second copy lived inline in `index.ts` (unimportable). It was only reachable
  once extracted into `send-push/types.ts`. A duplicated mapping that cannot be
  imported cannot be tested; treat "it is only a few lines" as the reason to
  extract it, not to leave it.
- The Web Push endpoint allowlist is **not** duplicated into the Edge Function,
  so it has no drift surface. The sender never fetches a client-supplied URL.

### 4. `/api/notifications/track` was an existence oracle — **FIXED**

- **Was:** the route returned `500` for both `Notification not found` and
  `Forbidden`. That is not merely the wrong status — it is an oracle. Because
  `record_notification_event` filters on the caller, "row exists but is not
  yours" is a *different* condition from "no such row", and any difference in
  the response lets an authenticated caller test whether a notification id
  exists. Ids are uuid-shaped and unguessable, so the practical risk is low, but
  the endpoint should not answer the question at all.
- **Fix:** both conditions collapse to one `404` with one message
  (`Notification not found`). Same status, same body, no signal. Genuine RPC
  failures still return `500`, so real breakage stands out instead of hiding
  behind routine stale-row noise.
- **Test:** `src/app/api/notifications/track/route.test.ts` asserts the two
  conditions are byte-identical in response.

  > The stale-row case is real, not theoretical: GF-04's like-dedupe **`DELETE`s**
  > the superseded `Notification` row, so a push already in the tray legitimately
  > references a row that no longer exists.

## Notification Privacy

- In-app notification records are private to the user
- Push payloads use minimal notification data (title, body, url)
- No private data in push payload beyond what the user owns
- Notification center respects user privacy settings

## Test Coverage

**Covered by `src/lib/notifications/*.test.ts` + `src/app/api/notifications/track/route.test.ts` (262 assertions):**

1. Endpoint allowlist: metadata IP, lookalike host, credentials, non-https,
   scheme smuggling, over-long value
2. Route building + path-boundary rejection (`/video-evil`, `//evil.com`,
   `javascript:`, traversal)
3. Type normalization incl. lowercase live aliases (`broadcast`, `legal`)
4. Delivery state transitions, terminal-state resurrection refusal, lease recovery
5. Provider status classification (404/410 invalidate; 429/5xx/0 retry)
6. Edge mirror agreement across all of the above, **including key-for-key parity
   of the preference and priority tables**
7. `track` route: auth, validation, id truncation, and the **indistinguishable
   404** for "gone" vs "not yours"

**Still to cover (requires a native client or a live provider):**

8. Cross-user subscription attempt
9. Subscription deduplication end-to-end
10. Notification preference round-trip through the UI (the **sender-side** gate is
    now drift-tested; the settings screen itself is not)
11. Native device registration + real FCM delivery (no device exists yet)

## Native (FCM) Security Posture — 2026-10-31

The native path is implemented but **dormant**; no Firebase project exists and
no device is registered.

- `device_registrations` holds FCM tokens, kept **separate** from
  `push_subscriptions` (spec requirement — browser Web Push fields must not
  carry native tokens).
- RLS enabled with a **`restrictive` deny-all** policy for `anon`/`authenticated`;
  all owner-scoped access goes through `SECURITY DEFINER` functions that derive
  the user from `auth.uid()`. A client-supplied user id is never trusted.
  The policy is `restrictive` **on purpose**: a `permissive ... using (false)`
  policy is OR'd with every other permissive policy and therefore denies
  nothing (`false OR true` is `true`), which would have left the table protected
  only by Postgres default-denying when no permissive policy exists. Verified
  against a real database both ways, and asserted in
  `scripts/dry-run-rls-behaviour.mjs`.
- **`permissive` deny policies on ten pre-existing production tables were
  corrected to `restrictive` by migration `202610310006`.** The complete set is
  eight tables carrying a `*_deny_public` policy —
  `brand_pilot_products`, `brand_pilots`, `interaction_events`, `landing_tests`,
  `referral_events`, `search_misses`, `waitlist`, `watch_progress` — and two
  carrying `*_deny_api`: `push_delivery_queue`, `push_subscriptions`
  (see ARCHITECTURE §7, Defect F). Proof: in a rolled-back transaction, the old
  permissive deny plus a future permissive policy exposed **1** row to `anon`;
  the restrictive form exposed **0**. Verified live on 2026-10-31 —
  `select tablename, policyname, permissive from pg_policies where
  schemaname='public' and permissive='RESTRICTIVE'` returns exactly twelve rows:
  these ten, plus `device_registrations` and `notification_deliveries`, which
  shipped restrictive from the start. No `PERMISSIVE` deny policy remains.

  > Note: `waitlist_started` and `weekly_click` are **not** tables in this
  > database — they were removed along with the landing/waitlist feature
  > (TODO-010/011/012). Do not add them to this list.
- Tokens are stored raw but keyed by a `token_hash` (SHA-256), so indexes,
  logs and admin views never have to carry the secret. Owner-scoped RPCs revoke
  by hash and **blank the token** on revocation.
- Provider RPCs (`get_user_device_registrations`,
  `mark_device_registration_expired`) are granted to `service_role` only.
- No raw token or endpoint appears in any admin- or public-facing API response.
- The FCM service-account private key lives in **Edge Function secrets**
  (`Deno.env`), never in `app_setting`, never in the repo, never in a bundle.
  `notification_configuration_health()` returns **booleans only**, so it is
  safe to expose to an authenticated admin surface.
- Adapter errors are sanitised before logging

### SSRF allowlist, adversarially verified (2026-10-31)

### Sender authentication: constant-time comparison (fixed 2026-10-31)

`send-push/index.ts` authorises callers against two secrets: the project
**service-role key** and the rotating **dispatch secret** in `app_setting`. Both
were compared with `===`, which short-circuits at the first differing byte and so
leaks the length of the correct prefix through response time. Since the
service-role key bypasses RLS, that is a byte-by-byte oracle on the most valuable
secret in the surface.

This was **not a novel convention being introduced** — roughly ten other call
sites in this repo already compare secrets constant-time, including the sibling
`bunny-cleanup` Edge Function, with comments naming the risk. `send-push` was the
outlier. Both comparisons now go through `timing-safe.ts`:

- the loop accumulates over the **full length**, with no early return, tracked by
  helper `timingSafeEqualString`
- an **empty** configured secret fails closed, so a deployment with no secret set
  does not accept a bare `Bearer `
- the raw secret without the `Bearer` scheme never authenticates
- legitimate callers see **identical behaviour**: the outer `startsWith("Bearer ")`
  guard means the compared value was always `"Bearer " + token`

Pinned by 20 assertions and mutation-tested 5/5. The gate deliberately does **not**
claim to measure timing — it pins the structural properties that make the
constant-time guarantee true, which is what a refactor would break.

**Verified against the live secret, not only synthetic values.** The stored
`push_dispatch_secret` is real (64 characters), so the fix was exercised against it
directly: correct token accepted, last-character mutation and short prefix both
rejected, bare secret rejected, empty secret fails closed. The secret was not
printed or persisted - only boolean outcomes were read, and the harness was deleted
afterwards. See `NOTIFICATION_TEST_PLAN.md` §1.

**Residual risk.** Constant-time comparison narrows the channel; it does not make
the function indistinguishable. A rejected request and an accepted one differ
observably in outcome regardless of timing. What is removed is the ability to
recover the secret **incrementally**.

`validatePushEndpoint` is the control that stops the sender from being used as a
request-forgery primitive. It is an **allowlist** of the four real browser push
services (FCM, Mozilla autopush, Apple, WNS), matched by suffix with a separator
requirement, plus explicit IP-literal, credential, scheme and length checks.

It is now attacked rather than merely sampled: **58 assertions** cover 33 malformed
destinations (decimal/hex/octal/IPv4-mapped addresses, prefix and suffix lookalikes
around an allowed host, `%2e` and `%40` encodings, NUL and newline injection,
localhost / docker / kubernetes / metadata names, and non-network schemes) and 8
legitimate endpoints that must keep working.

- **7/7 mutations caught**, including removing each guard clause and switching the
  suffix match to `includes()` or to a separator-less `endsWith()`.
- The false-negative direction is pinned deliberately: a mutation making the
  allowlist require *all* suffixes fails 11 assertions. A control that blocks
  delivery is an outage, not a control.
- Writing it corrected **two false assumptions**, both in the test rather than the
  guard: a backslash authority payload and an empty-userinfo payload both resolve to
  the allowed host, so accepting them is correct. They now assert the resolved
  destination instead.

**Residual risk, stated plainly:** validation happens at subscribe time and at send
time, against the **stored string**. The sender does not resolve DNS and re-check
the resulting address, so a future allowlisted hostname that an attacker could
influence via DNS would not be caught here. That is accepted for Phase 1 because
the allowlist is a fixed set of well-known public services, not a wildcard.
: a regex replaces anything
  token-shaped with `[redacted]`.

### What has actually been verified about the adapter (updated 2026-10-31)

The adapter was previously described only as "dormant", which said nothing about
whether it had ever run. It had not: the module had no test, and the drift gate
imports only `routes.ts` / `urls.ts` / `delivery-states.ts` / `types.ts`. Nothing
had ever built one of its payloads.

`fcm-adapter.test.ts` (20 tests, runs in `npm test`) now executes it **offline**,
with no Firebase project, no service account and no network access:

- **config parsing** — both the JSON-blob and discrete-env paths, including the
  literal `\n` a pasted secret carries; a partial config yields `null` rather than
  a throw, so the adapter stays inert when unconfigured
- **payload shape** — no top-level `notification` block (so the OS and the client
  cannot both display), and every field the client needs to render is in `data`
- **the APNs header contract** — `apns-priority: "5"` and
  `apns-push-type: "background"`, both of which were wrong or absent (**defects
  K and L**, ARCHITECTURE §7)
- **the RS256 signing path** — the signed JWT is verified against the matching
  **public** key, which is the only proof the PEM→DER→CryptoKey conversion and the
  signature are correct. Claims (`iss`, `scope`, `aud`, `iat`, `exp`) and URL-safe
  unpadded base64 are asserted; a malformed PEM is asserted to reject rather than
  sign nothing.

Both fixes were **mutation-tested** — reverting either makes the gate fail, and
`fcm.ts` was restored byte-identical after each run.

**This is still not a delivery claim, and must not be read as one.** No Firebase
project, service account or device exists; nothing here has reached APNs or FCM,
and no user has seen a native notification. The signing path is verified to
*produce a valid assertion*; whether Google accepts the exchange, whether the
provider accepts the message, and whether it reaches a device are three separate
things, none of which this gate establishes. Provider acceptance would still not
be delivery, and delivery would still not be a read.
