# Unified Notification Backend (Plan 1) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Extend Getnayi's existing, working Web Push pipeline into one authoritative notification engine that additionally supports native FCM devices, with per-device delivery tracking and a registry-driven type/deep-link contract — without breaking the live PWA push path.

**Architecture:** The existing Supabase-backed engine (Notification → trigger → push_delivery_queue → Edge Function `send-push` → Web Push) stays authoritative and unchanged at its core. We add (a) a unified device registry that keeps browser subscriptions distinct from native token registrations, (b) a per-device/sender delivery ledger so one notification to N devices is N tracked deliveries, (c) an isolated FCM provider adapter that is **dormant** until Firebase credentials exist, (d) shared TS registries for notification types and deep-links, and (e) fixes to three live defects found in reconnaissance (apex/www deep-link drop, nonexistent `/notifications` route, `/pricing` missing from the service worker).

**Tech Stack:** PostgreSQL/Supabase (hand-authored migrations), Supabase Edge Functions (Deno), TypeScript, Vitest, Next.js 15 App Router.

**Spec:** This plan implements Part 1, 3, 4, 5, 6, 7 (server side only), 9, 10 (A/F), 11, 14 (event model), 15, 16, 17, 18, 24 of the unified notification platform request. Parts 2, 8, 19, 21, 22 (native client, campaigns, admin console) are **deferred to Plan 2/3** — no mobile app exists and no Firebase/Apple project exists.

---

## Global Constraints

- **Never commit, push, merge, reset, or rebase.** Part 24 is explicit. The working tree contains an unrelated in-progress rate-limiting campaign (23 modified + 9 untracked files) that must be preserved untouched.
- **Migrations are written, NOT applied.** User decision. Hand-apply via SQL editor. Every migration must be additive, idempotent, and re-runnable.
- **Never run destructive production migrations or send bulk notifications.**
- **Do not break the live PWA push path.** `push_subscriptions`, `push_delivery_queue`, `Notification`, `notification_events`, `dispatch_push_on_notification()`, `process_push_queue()`, and the `send-push` Edge Function all currently work in production (0 pending, 0 failed). Changes must be additive and backward-compatible.
- `Notification.type` is **`text`, not an enum**. Live values are mixed-case (`broadcast`, `legal`, `SECURITY`, `ACCOUNT_UPDATE`, ...). Any type registry must normalize case and must not require a schema change to add a type.
- **`src/lib` is forked into `apps/admin/src/lib`, and `src/types/database.types.ts` into `apps/admin/src/types/database.types.ts`.** Per AGENTS.md/DEBT-003, a module present in both trees must be byte-identical. New modules that admin does not need go **only** in `src/lib` (no admin copy → no drift).
- No raw device tokens or browser endpoints in public/admin-facing API responses. No secrets in logs.
- Reuse the house style: Edge Functions use `serve(async (req: Request) => {})` with `https://deno.land/std@0.177.0/http/server.ts`; DB helpers are `SECURITY DEFINER` with `SET search_path TO 'public'`.
- **Secrets:** production `vapid_private_key`, `push_dispatch_secret`, and a Discord `alert_webhook_url` were surfaced during reconnaissance. Do not restate them, do not write them to any file, and do not include them in docs or tests.

## Review Focus

- **Apex vs www deep links.** Both `getnayi.com` and `www.getnayi.com` serve 200 with no redirect. The Edge Function hardcodes `BASE_URL = "https://www.getnayi.com"` while `sw.js` validates against `self.location.origin` — so an apex-registered PWA silently discards the target route and opens `/activity`. A user tapping a push expects the specific video/profile; they must not get the generic activity feed.
- **Idempotency of `push_delivery_queue`.** The trigger INSERTs a queue row and `process_push_queue` also selects pending rows. If both ever act on the same row uncoordinated, a user gets duplicate pushes. A user should receive one push per notification per device.
- **Case-sensitivity of notification types.** `broadcast` and `legal` exist lowercase. A registry that only matches `BROADCAST` would drop the deep-link for 76 of 140 live notifications and fall back to `/activity`.
- **Backward compatibility of the queue.** Only `sent` and `skipped` have ever been written. New states/columns must not invalidate existing rows or the running `process_push_queue`.
- **Dormant FCM must be inert.** With no Firebase credentials, the native path must no-op and log once — it must never throw into the notification transaction, because that would break Web Push for every user.

---

## File Structure

**Create — migrations (additive, hand-applied):**

| File | Responsibility |
|---|---|
| `supabase/migrations/202610310001_notification_domain_extend.sql` | Additive columns on `Notification` (actorId, route, expiresAt, dedupeKey, collapseKey, schemaVersion) + expiry/dedupe indexes. Backfills nothing. |
| `supabase/migrations/202610310002_device_registrations.sql` | New `device_registrations` table for native FCM tokens + RLS deny-all + indexes + owner-scoped RPCs + service-role provider RPCs. |
| `supabase/migrations/202610310003_delivery_ledger.sql` | New `notification_deliveries` table (per-device delivery record) + lease/claim columns + indexes + RLS deny-all + claim/complete/suppress/expire RPCs. |
| `supabase/migrations/202610310004_provider_config.sql` | `app_setting` switches `fcm_enabled` / `fcm_project_id` + `notification_configuration_health()` returning booleans only. Seeds **no** credentials. |
| `supabase/migrations/202610310005_push_queue_lease.sql` | Add lease columns to `push_delivery_queue` + widen status CHECK with `processing` + `expire_stale_push_queue()`. Note: this migration **does** replace the body of `expire_stale_push_queue()` with an age-only version (drops the `attempts >= 5` clause) — it is not "no function body changes". |
| `supabase/migrations/202610310006_rls_restrictive_and_sweep_scheduling.sql` | Part A: reformulate the 10 pre-existing `permissive` deny policies (`interaction_events`, `watch_progress`, `waitlist`, `search_misses`, `landing_tests`, `referral_events`, `brand_pilots`, `brand_pilot_products`, `push_subscriptions`, `push_delivery_queue`) as `restrictive`. Part B: schedule both expiry sweeps on pg_cron — `expire-stale-notifications` daily 05:10, `expire-stale-push-queue` daily 05:20. |

**Create — shared TS (main app only, no admin fork):**

| File | Responsibility |
|---|---|
| `src/lib/notifications/types.ts` | Notification-type registry: canonicalization, lowercase-alias mapping, preference key, default TTL, priority, push-eligibility. |
| `src/lib/notifications/routes.ts` | Deep-link route registry: type → allowed internal route, with path-boundary-safe validation. |
| `src/lib/notifications/delivery-states.ts` | Delivery state machine + legal transitions + `classifyProviderStatus` (single source of truth for SQL and TS). |
| `src/lib/notifications/push-endpoint.ts` | Web Push endpoint allowlist (SSRF guard) keyed by real browser push services. |

**Create — Edge Function (isolated; Deno cannot import from `src/`):**

| File | Responsibility |
|---|---|
| `supabase/functions/send-push/urls.ts` | Route allowlist + `normalizeRoute` (fixes the apex/www bug by emitting relative paths). |
| `supabase/functions/send-push/routes.ts` | Deep-link resolver — **mirror** of `src/lib/notifications/routes.ts`. |
| `supabase/functions/send-push/delivery-states.ts` | Provider status classifier — **mirror** of the matching half of `src/lib/notifications/delivery-states.ts`. |
| `supabase/functions/send-push/types.ts` | Type → preference-key + priority tables and `normalizeType` — **mirror** of the matching half of `src/lib/notifications/types.ts`. Extracted out of `index.ts` *because* it was inline: an inline copy cannot be imported, so it cannot be drift-tested, and it had in fact drifted. |
| `supabase/functions/send-push/providers/fcm.ts` | FCM HTTP v1 adapter. Dormant unless credentials present; never throws. |

The Web Push send loop stays **inline** in `index.ts`. Extracting it into `providers/web-push.ts` would have churned the one code path that is currently working in production for zero behavioural gain, so it was deliberately not done (see "Rejected" below).

**Modify:**

| File | Change |
|---|---|
| `supabase/functions/send-push/index.ts` | Remove hardcoded `BASE_URL`; use the route resolver; consult native devices; best-effort ledger acks; FCM leg; per-channel `sent` event. |
| `src/app/api/push/subscribe/route.ts` | Replace the "any https URL" check with the push-service allowlist (SSRF guard). |
| `public/sw.js` | Accept both apex and `www` when validating deep links; single `ALLOWED_ROUTES` list. |

**Tests (create):**

| File | Responsibility |
|---|---|
| `src/lib/notifications/types.test.ts` | Type normalization, alias mapping, TTL/priority defaults. |
| `src/lib/notifications/routes.test.ts` | Route building + path-boundary rejection (`/video-evil`). |
| `src/lib/notifications/delivery-states.test.ts` | Transition-table invariants + status classification. |
| `src/lib/notifications/push-endpoint.test.ts` | SSRF rejection (metadata IP, arbitrary host, credentials, scheme). |
| `src/lib/notifications/sw-routes.test.ts` | The `public/sw.js` copy of the route allowlist — the third copy, and the one that actually decides where a tapped notification lands. |
| `src/app/api/notifications/track/route.test.ts` | `track` route: auth, validation, id truncation, and the indistinguishable 404 for "gone" vs "not yours". |
| `src/lib/notifications/edge-mirror.test.ts` | **Drift gate:** runs one shared fixture table through both the app and Edge copies and fails on any disagreement. Covers routes, delivery states, and — added after the preference drift was found — type normalization, preference keys and priority. |
| `src/lib/notifications/fcm-adapter.test.ts` | FCM adapter permanent gate (20 tests): RS256 assertion, no network, no Firebase; mutation-tested. |
| `src/lib/notifications/sw-execution.test.ts` | Evaluates the real `public/sw.js`. (18 tests): apex↔www, lookalike hosts, protocol, boundary, array agreement. |
| `src/lib/notifications/push-endpoint-adversarial.test.ts` | SSRF adversarial permanent gate (58 tests): malformed destinations refused, real push services accepted. |
| `src/lib/notifications/timing-safe-auth.test.ts` | Timing-safe auth permanent gate (20 tests): every single-character mutation refused, empty secret fails closed. |

**Create — tooling:**

| File | Responsibility |
|---|---|
| `scripts/dry-run-migrations.mjs` | Read-only migration validator: applies the named set in order inside one always-rolled-back transaction, then applies it a second time to prove idempotence. |
| `scripts/dry-run-ledger-behaviour.mjs` | Read-only **behavioural** validator for the delivery-ledger RPCs. The DDL validator proves the migrations *apply*; this proves what the functions *do* — claim, wrong-token rejection, null-token ack, lease recovery, terminal-state immunity, attempt ceiling. Seeds its own user/subscription/deliveries inside the same rolled-back transaction. |
| `scripts/dry-run-rls-behaviour.mjs` | Read-only RLS validator: 8/8 fail-closed checks asserting policy form (found defect 16). |
| `scripts/dry-run-device-rpc.mjs` | Read-only device-RPC validator: 19/19 checks executing the four device RPCs + provider functions as real roles (found defects 17/18). |
| `scripts/dry-run-fanout-behaviour.mjs` | Read-only fan-out validator: 15/15 checks proving the `fcm_enabled` fail-closed gate and touch triggers (2 mutations caught). |
| `scripts/dry-run-provider-config.mjs` | Read-only provider-config validator: 17/17 checks + sentinel scan proving no key material leaks (4 mutations caught). |

---

### Task 1: Notification type registry

**Files:**
- Create: `src/lib/notifications/types.ts`
- Test: `src/lib/notifications/types.test.ts`

**Interfaces:**
- Consumes: nothing.
- Produces:
  - `export type NotificationType = string` (deliberately open — the DB column is `text`)
  - `export function normalizeNotificationType(raw: string | null | undefined): string` — trims, uppercases, maps known lowercase aliases (`broadcast`→`BROADCAST`, `legal`→`POLICY_UPDATE`) so existing rows resolve.
  - `export interface NotificationTypeSpec { canonical: string; preferenceKey: string | null; defaultTtlSeconds: number; priority: "normal" | "high"; pushEligible: boolean; }`
  - `export function getNotificationTypeSpec(raw: string | null | undefined): NotificationTypeSpec` — always returns a spec; unknown types get a safe default (`pushEligible: false` is **wrong** here — see step 3).
  - `export const NOTIFICATION_TYPES: readonly NotificationTypeSpec[]`

- [x] **Step 1: Write the failing test** — done; 8 assertions.

```ts
import { describe, expect, it } from "vitest";
import { getNotificationTypeSpec, normalizeNotificationType } from "./types";

describe("normalizeNotificationType", () => {
  it("uppercases canonical types", () => {
    expect(normalizeNotificationType("SECURITY")).toBe("SECURITY");
    expect(normalizeNotificationType("security")).toBe("SECURITY");
  });

  it("maps the two lowercase live aliases", () => {
    expect(normalizeNotificationType("broadcast")).toBe("BROADCAST");
    expect(normalizeNotificationType("legal")).toBe("POLICY_UPDATE");
  });

  it("survives null and whitespace", () => {
    expect(normalizeNotificationType(null)).toBe("SYSTEM");
    expect(normalizeNotificationType("  like  ")).toBe("LIKE");
  });
});

describe("getNotificationTypeSpec", () => {
  it("keeps legacy types push-eligible", () => {
    // broadcast + legal account for 76 of 140 live rows; dropping push for them
    // would silently stop delivering the two highest-volume types.
    expect(getNotificationTypeSpec("broadcast").pushEligible).toBe(true);
    expect(getNotificationTypeSpec("legal").pushEligible).toBe(true);
  });

  it("gives security a long TTL and high priority", () => {
    const s = getNotificationTypeSpec("SECURITY");
    expect(s.priority).toBe("high");
    expect(s.defaultTtlSeconds).toBeGreaterThan(86400);
  });

  it("makes likes short-lived", () => {
    expect(getNotificationTypeSpec("LIKE").defaultTtlSeconds).toBeLessThanOrEqual(86400);
  });

  it("returns a safe spec for an unknown type", () => {
    const s = getNotificationTypeSpec("SOMETHING_NEW");
    expect(s.canonical).toBe("SOMETHING_NEW");
    expect(s.preferenceKey).toBeNull();
    expect(s.pushEligible).toBe(true);
  });
});
```

- [x] **Step 2: Run test to verify it fails** — FAIL, unresolved import `./types`.

Run: `npx vitest run src/lib/notifications/types.test.ts`
Expected: FAIL — "Failed to resolve import ./types".

- [x] **Step 3: Write minimal implementation** — as written below.

```ts
export type NotificationType = string;

export interface NotificationTypeSpec {
  canonical: string;
  preferenceKey: string | null;
  defaultTtlSeconds: number;
  priority: "normal" | "high";
  pushEligible: boolean;
}

const DAY = 86_400;

const ALIASES: Record<string, string> = {
  BROADCAST: "BROADCAST",
  LEGAL: "POLICY_UPDATE",
};

const SPECS: Record<string, Omit<NotificationTypeSpec, "canonical">> = {
  LIKE:              { preferenceKey: "likes",             defaultTtlSeconds: DAY,     priority: "normal", pushEligible: true },
  COMMENT:           { preferenceKey: "comments",          defaultTtlSeconds: DAY,     priority: "normal", pushEligible: true },
  REPLY:             { preferenceKey: "comments",          defaultTtlSeconds: DAY,     priority: "normal", pushEligible: true },
  MENTION:           { preferenceKey: "mentions",          defaultTtlSeconds: DAY,     priority: "normal", pushEligible: true },
  FOLLOW:            { preferenceKey: "followers",         defaultTtlSeconds: 2 * DAY, priority: "normal", pushEligible: true },
  CREATOR_UPDATE:    { preferenceKey: "creator_updates",   defaultTtlSeconds: 3 * DAY, priority: "normal", pushEligible: true },
  PRODUCT_UPDATE:    { preferenceKey: "product_updates",   defaultTtlSeconds: 3 * DAY, priority: "normal", pushEligible: true },
  PRICE_DROP:        { preferenceKey: "price_drops",       defaultTtlSeconds: 2 * DAY, priority: "normal", pushEligible: true },
  POLICY_UPDATE:     { preferenceKey: "legal_updates_push", defaultTtlSeconds: 30 * DAY, priority: "normal", pushEligible: true },
  SECURITY:          { preferenceKey: "security_alerts",   defaultTtlSeconds: 30 * DAY, priority: "high",   pushEligible: true },
  ACCOUNT_UPDATE:    { preferenceKey: "security_alerts",   defaultTtlSeconds: 30 * DAY, priority: "high",   pushEligible: true },
  SUBSCRIPTION:      { preferenceKey: null,                defaultTtlSeconds: 7 * DAY, priority: "normal", pushEligible: true },
  MODERATION:        { preferenceKey: null,                defaultTtlSeconds: 14 * DAY, priority: "normal", pushEligible: true },
  REPORT_UPDATE:     { preferenceKey: null,                defaultTtlSeconds: 14 * DAY, priority: "normal", pushEligible: true },
  BRAND_OPPORTUNITY: { preferenceKey: "brand_opportunities", defaultTtlSeconds: 7 * DAY, priority: "normal", pushEligible: true },
  BROADCAST:         { preferenceKey: "platform_updates",  defaultTtlSeconds: 7 * DAY, priority: "normal", pushEligible: true },
  SYSTEM:            { preferenceKey: "platform_updates",  defaultTtlSeconds: 7 * DAY, priority: "normal", pushEligible: true },
};

// Unknown types stay push-eligible. A new producer must not have its
// notifications silently dropped from push just because the registry lags;
// the preference gate still applies and pushEligible is a coarse kill switch.
const FALLBACK: Omit<NotificationTypeSpec, "canonical"> = {
  preferenceKey: null,
  defaultTtlSeconds: DAY,
  priority: "normal",
  pushEligible: true,
};

export function normalizeNotificationType(raw: string | null | undefined): string {
  const key = (raw ?? "").trim().toUpperCase();
  if (!key) return "SYSTEM";
  return ALIASES[key] ?? key;
}

export function getNotificationTypeSpec(raw: string | null | undefined): NotificationTypeSpec {
  const canonical = normalizeNotificationType(raw);
  return { canonical, ...(SPECS[canonical] ?? FALLBACK) };
}

export const NOTIFICATION_TYPES: readonly NotificationTypeSpec[] = Object.entries(SPECS).map(
  ([canonical, spec]) => ({ canonical, ...spec })
);
```

- [x] **Step 4: Run test to verify it passes** — 8/8 green.

Run: `npx vitest run src/lib/notifications/types.test.ts`
Expected: PASS (all 7 assertions).

> **This task's interface list contained the seed of a real production bug.** Step 3's
> comment claimed "the preference gate still applies" for unknown types, and the
> SPECS table maps `BROADCAST`/`SYSTEM` to `platform_updates`. Neither was true at
> the time: the gate is applied by the *sender*, whose type→preference map lived
> inline in `index.ts` and had **no entry for `platform_updates` at all**. The
> registry declared a preference that nothing consumed, and because the sender's
> copy was inline — hence unimportable — no test could see it. It was found only
> after extracting that copy into `send-push/types.ts` and extending
> `edge-mirror.test.ts` to compare the two tables. See §7.

- [x] **Step 5: Verify no admin fork is required** — PASS, 0 drifted. This module is root-app only; nothing imports it from `apps/admin`.

Run: `node scripts/verify-lib-fork.mjs`
Expected: PASS — no new `apps/admin/src/lib/notifications/` copy exists, so no drift.

- [x] **Step 6: Do NOT commit** (Global Constraints). Changes remain in the working tree, uncommitted.

---

### Task 2: Deep-link route registry (shared) + allowlist

**Files:**
- Create: `src/lib/notifications/routes.ts`
- Test: `src/lib/notifications/routes.test.ts`

**Interfaces:**
- Consumes: `normalizeNotificationType` from `./types`.
- Produces:
  - `export const ALLOWED_ROUTE_PREFIXES: readonly string[]`
  - `export const NOTIFICATION_FALLBACK_ROUTE = "/activity"`
  - `export function isSafeInternalRoute(route: unknown): route is string`
  - `export function buildNotificationRoute(type, data): string`

**Key decision — boundary matching.** Prefixes ending in `/` are boundary matches (`/video/` accepts `/video/abc`, rejects `/video-evil`); prefixes without a slash are exact-or-slash matches. A plain `startsWith` would let `/video-evil` through.

**Key decision — route correction.** `/notifications` does **not** exist in this app; the notification centre is `/alerts` (verified on disk: `src/app/(main)/alerts/`). All three route lists were corrected.

- [x] **Step 1: Write the failing test** — 9 assertions incl. `/video-evil`, `//evil.com`, `javascript:`, `/video/../../etc`.
- [x] **Step 2: Run to verify it fails** — FAIL, unresolved import.
- [x] **Step 3: Implement.**
- [x] **Step 4: Run to verify it passes** — 9/9 green.

---

### Task 3: Delivery state machine

**Files:** Create `src/lib/notifications/delivery-states.ts` · Test `src/lib/notifications/delivery-states.test.ts`

**Interfaces:** `DELIVERY_STATES`, `DeliveryState`, `TERMINAL_DELIVERY_STATES`, `canTransition`, `isTerminalDeliveryState`, `MAX_DELIVERY_ATTEMPTS = 5`, `backoffSeconds`, `classifyProviderStatus`.

**Key decision — `classifyProviderStatus(0)` is retryable.** `0` is not an HTTP status; it is the sentinel for "never reached the provider" (DNS/network/auth-exchange failure). Treating it as terminal would record a transient blip as a permanent failure. This divergence was caught by the Task 6 drift test.

- [x] **Step 1–4:** 14 assertions green, including terminal-state resurrection refusal and lease recovery (`PROCESSING → PENDING`).

---

### Task 4: Web Push endpoint allowlist (SSRF guard)

**Files:** Create `src/lib/notifications/push-endpoint.ts` · Test `push-endpoint.test.ts` · Modify `src/app/api/push/subscribe/route.ts`

**Why:** The sender issues a server-side POST to the stored endpoint. The route previously accepted *any* parseable https URL, so an authenticated user could persist `https://169.254.169.254/latest/meta-data/…` and have the Edge Function fetch it — a server-side request forgery primitive.

**Key decision — allowlist, not denylist.** Denying private ranges is a losing game; allowing only the four real browser push services is correct by construction. Verified against live data: the production allowlist matches real traffic (the observed active-subscription count was 3 at the time of Evidence; earlier reconnaissance recorded 10 `fcm.googleapis.com` endpoints — see the reconciliation note below).

**Accepted trade-off:** a push service whose hostname is not listed will be rejected. Given the live data and that the four engines (FCM, Mozilla autopush, Apple, WNS) cover every browser that can deliver Web Push, this is the safe direction to fail.

- [x] **Step 1–4:** 7 assertions green (metadata IP, `fcm.googleapis.com.evil.com`, credentials, non-https, length cap).

---

### Task 5: Edge Function mirrors + drift gate

**Files:** Create `supabase/functions/send-push/{urls,routes,delivery-states,providers/fcm}.ts` · Test `src/lib/notifications/edge-mirror.test.ts`

**Why a mirror and not an import:** `tsconfig.json` excludes `supabase/functions`, and a Deno function deploys only its own directory, so the Next.js `@/` alias does not resolve. Drift is therefore made *observable* rather than prevented structurally: one fixture table is run through both copies and any disagreement fails the suite.

> **`tsconfig.json` gained `allowImportingTsExtensions: true` and must keep it.** The drift test imports the edge mirrors, and `send-push/routes.ts` imports `./urls.ts` *with* the extension (Deno style). `tsc` follows that chain, so without the flag `npm run typecheck` fails with two `TS5097` errors:
>
> ```
> supabase/functions/send-push/routes.ts(15,32): error TS5097: An import path can only
> end with a '.ts' extension when 'allowImportingTsExtensions' is enabled.
> ```
>
> Verified by removing it and re-running `tsc`. It is inert otherwise (the app already sets `noEmit`). Revert it and `typecheck` breaks — it is not leftover churn.

- [x] **Step 1–4:** 57 assertions green at the time; **90 today** after being extended to cover the sender's preference/priority tables **and the allowlist arrays** (see "Defects Found By The Gates"). **This test found the `status 0` divergence on its first run** (edge mirror said retryable, app copy said terminal) — proof the gate catches real drift, not just theoretical drift.

---

### Task 6: FCM adapter (dormant)

**Files:** Create `supabase/functions/send-push/providers/fcm.ts`

**Hard requirement — inertness.** With no Firebase project configured, every function returns a `notConfigured` result and **never throws**. A throw would propagate into the notification path and break Web Push for every user, which is strictly worse than native push not working.

**Key decisions:**
- **WebCrypto, not `firebase-admin`.** The Admin SDK depends on Node internals and gRPC that are unreliable in Deno, for what is a single RS256 signature. `crypto.subtle` does it directly. (The earlier plan named `jose`; the implementation uses WebCrypto and the doc comment was corrected to match.)
- **No `notification` block in the payload.** The native client renders from `data`, so the OS and the app can never both display the same message. Title/body travel in `data`.
- **Access token cached in module scope** with a 60-second safety window; never a long-lived hardcoded token.
- **Errors sanitised** — a regex strips anything token-shaped before it can reach a log.

- [x] **Step 1–3:** Implemented; `deno check` passes, and in Deno (the production runtime) `env()` still takes its `Deno.env` branch — verified by a probe against real Deno, not only under Node.
- [x] **Step 4 (added 2026-10-31): executed, and pinned permanently.** The adapter had no test and was not imported by the drift gate, so **nothing had ever built one of its payloads**. `fcm-adapter.test.ts` now runs it inside `npm test` — config parsing, payload shape, the APNs header contract, and the full RS256 signing path with the signature verified against the matching public key. It found **defects 21 and 22**. Prerequisite: `env()` gained a `process.env` fallback (Deno branch tried first, production behaviour unchanged), because under the Node test runner `env()` silently returned `""` — which is exactly why the module had no gate. Three mutations of the fixes are caught, restoring the file byte-identical each time.
- **Still not proven:** that FCM or APNs *delivers*. That needs a real Firebase project, service account and device, none of which exist. See §4 and follow-up 3.

---

### Task 7: Sender integration

**Files:** Modify `supabase/functions/send-push/index.ts`

**Changes:**
1. Removed `BASE_URL = "https://www.getnayi.com"` and the local `ALLOWED_ROUTES`/`isAllowedUrl`/`getNotificationRedirectUrl` copies → imports the shared modules.
2. Consults **both** web subscriptions and native devices before the "nothing to deliver" short-circuit. Previously a user with a native device but no browser subscription would have been skipped as `no_subscriptions`.
3. Best-effort ledger acks (`ensure_notification_deliveries` + `complete_notification_delivery`) wrapped so a ledger failure can never prevent a send. The migrations are not applied yet, so this is required for correctness today, not just hygiene.
4. FCM leg, contained in try/catch so an adapter bug cannot change the Web Push outcome.
5. **One `sent` event per channel, not per device**, labelled `ios` or `android`. Emitting one per device would multiply the existing analytics metric by device count for no extra truth; per-device detail lives in the ledger.

- [x] `deno check index.ts` → exit 0.

---

### Task 8: Migrations + read-only dry-run validation

**Files:** Create the six migrations · Create `scripts/dry-run-migrations.mjs`

**Why a validator:** these migrations are hand-applied via the SQL editor, so a typo is discovered *during* a manual production edit. Nothing else in the toolchain parses SQL — tsc and eslint do not see it and there is no ORM.

**How it is read-only:** every file is applied inside one transaction that is **unconditionally rolled back**. Validated on the live database and then confirmed untouched:

```
device_registrations_exists  ledger_exists  notification_actorid_cols  queue_claim_token_cols  fcm_enabled_rows
false                        false          0                          0                       0
```

**Cumulative, not per-file.** The first validator version checked each file in isolation and reported a false failure — `0003` references the table created by `0002`. Applying them in filename order (their real order) is the correct model.

- [x] All six apply in order, and again a second time (idempotence proven), leaving the database unchanged.

---

### Task 9: Three live defects fixed + a third drift gate

**Defect A — apex/www deep links (silent, user-visible).** Both `getnayi.com` and `www.getnayi.com` serve 200 with no redirect, but the sender hardcoded `www` while `sw.js` compared full origins. An apex-installed PWA rejected every deep link and opened `/activity` instead of the target video. Fixed by emitting **same-origin relative paths** and comparing www-normalised hostnames.

**Defect B — `/notifications` does not exist.** The route lists referenced a route the app does not have; the notification centre is `/alerts`. Corrected in all three lists.

**Defect C — `/pricing` missing from the service worker.** Found by the new `sw-routes.test.ts` on its first run. `/pricing` was a legal registry route but absent from `sw.js ALLOWED_ROUTES`, so such a notification would have silently opened `/activity` — the same failure class as Defect A, through a third door.

**The third copy.** The allowlist exists in three places, and only two were gated:

| Copy | Role | Gated by |
|---|---|---|
| `src/lib/notifications/routes.ts` | canonical (validates + builds) | `routes.test.ts` |
| `supabase/functions/send-push/urls.ts` | edge mirror | `edge-mirror.test.ts` |
| `public/sw.js` `ALLOWED_ROUTES` | **the final gate — decides where the user lands** | **`sw-routes.test.ts` (new)** |

The service worker is the one that actually matters, because it re-validates at push *and* click time and falls back to `/activity` when a route is not allowed. `sw-routes.test.ts` parses the array out of `sw.js` (it is a plain script, not a module) and re-validates it against the registry. It also asserts the service worker still uses the boundary rule the test models, so changing its matching semantics fails loudly rather than passing vacuously.

---

## Defects Found By The Gates

Each gate found a real defect rather than confirming work already believed correct. That is the evidence they are worth their maintenance cost.

| Gate | Defect | Consequence if shipped |
|---|---|---|
| `edge-mirror.test.ts` | status `0` (network failure) classified `retryable` in the edge copy, terminal in the app copy | a transient network blip recorded as a permanent delivery failure |
| `sw-routes.test.ts` | `/pricing` in the registry but absent from `sw.js` | notification opens `/activity` instead of `/pricing` |
| `dry-run-migrations.mjs` | per-file validation reported a false failure (`0003` needs `0002`) | validator itself was wrong; caught by validating cumulatively |
| `dry-run-migrations.mjs` | `notification_delivery_stats` used `count(*) over ()` inside `GROUP BY` | invalid SQL, discovered at apply time in a manual edit |
| own review | `complete_notification_delivery` used `claim_token = NULL` | matches nothing in SQL → every non-leased ack silently no-ops |
| own review | FCM emitted one `sent` event per device, labelled `ios` as `android` | analytics metric multiplied by device count; wrong channel |
| `edge-mirror.test.ts` (extended) | the sender's `TYPE_PREF_MAP` lived inline (unimportable, untestable) and had drifted: no type mapped to `platform_updates`, `security_alerts` missing `ACCOUNT_UPDATE`, `REPLY` unmapped. Proven by mutation-testing the gate — it reports exactly the three drifted keys. | **The live "Platform updates" toggle in Settings did nothing.** `broadcast` is the highest-volume production type (45/140 rows), so the toggle was inert for the majority of real sends, and disabling "Security alerts" still pushed account updates. |
| route review | `notifications/track` returned **500** when the RPC raised `Notification not found` | GF-04's like-dedupe **deletes** the superseded row, so a push already in the tray legitimately references a deleted notification — every stale `shown`/`clicked` was a client-visible 500, and real RPC breakage hid in the same bucket. Now 404. |
| route review | `push/preferences` GET omitted `no-store`, unlike all three sibling private GETs | per-user preferences were cacheable |
| doc review | the PATCH comment claimed "`Notification.id` is a uuid column" | factually wrong — the column is **`text`**; the comment justified a correct guard with a false reason, so the next reader would trust a false premise |
| sender review | `app_setting.fcm_enabled` was consulted **only** by `notification_configuration_health()` (reported, never enforced); FCM dispatch was gated purely on env credentials | the documented "flip the switch to disable native push, no redeploy" lever **did nothing**. A native-only user whose switch was off settled as `no_subscriptions`, indistinguishable from having no device. Fixed: the sender reads the switch, fails closed, and settles such rows as `fcm_disabled`. |
| self-review of the diff | **five edited files were silently converted from LF to CRLF** by the editing tooling; the repo stores LF (`core.autocrlf=false`), so a 22-line change to `public/sw.js` rendered as **982 lines** | unreviewable diffs — a real change can hide inside line-ending noise. Caught by comparing `git diff --numstat` against `--ignore-all-space`. All restored to LF; the change set is LF-clean. |
| mutation-testing the route gate | `edge-mirror.test.ts`'s route check was a **differential test over 15 fixed fixture paths**, so it could not see the allowlist *arrays*. Appending an edge-only prefix left **every notification test green** (all 132 that existed at the time; 146 today). | two allowlists could drift apart while the "drift gate" stayed green — the exact silent-failure class this work exists to fix. Closed by comparing the arrays entry-for-entry; the new assertion fails on the injected prefix. |
| behavioural validation of the ledger RPCs | `DELIVERY_STATES`/`TERMINAL_DELIVERY_STATES` and `TRANSITIONS` were two representations of one rule that **nothing compared**. `ACCEPTED` was listed as terminal while the table still gave it an outgoing edge to `EXPIRED` — contradicting the module's own prose ("any **non-terminal** state may become EXPIRED") and the SQL sweep, which filters to `PENDING/RETRY_PENDING/PROCESSING` and never touches an accepted row. | the state machine was a **false model**: a reader would believe an accepted delivery could expire. Not exploited today (`canTransition` has no production caller), but it is exactly the kind of doc-vs-code divergence that becomes a bug the moment someone wires the table into a worker. Table corrected; three invariants added that name `ACCEPTED` when reverted. |
| probing `complete_notification_delivery` directly (new assertions) | the function had **only a claim-token check and no state guard**, so any later ack overwrote a terminal row. Proven by driving a row to `ACCEPTED` and then acking `RETRY_PENDING` and `FAILED` down the same null-token path the sender uses — both returned `true` and **did** move the state. | this one is on the **production data path**, unlike the row above. It is reachable through the concurrency recorded as Defect C: the INSERT trigger dispatches immediately while the cron processor selects the same still-pending row, so two invocations run for one notification and the loser of the race overwrites the winner's `ACCEPTED` — destroying the record of a delivery that genuinely reached the provider, and re-sending it under any future worker. (A *sequential* retry after a clean success is not reachable: the queue row is marked `sent` and the processor selects only `pending`.) Fixed with a state guard; 6 assertions added, 4 of which fail when the guard is removed. |
| behavioural RLS validation (`dry-run-rls-behaviour.mjs`, new) | both new tables shipped their deny policy as **`as permissive`**. A permissive `using (false)` is OR'd with every other permissive policy, so it contributes nothing — adding a permissive `using (true)` to the table exposed every seeded row to `anon` (`visible=1`), while the same policy against a **restrictive** deny form stayed at `visible=0`. | the tables were protected only by Postgres default-denying when RLS is on with no permissive policy; the policy written to protect them was decoration. Adding any ordinary permissive policy to either table later (the expected path — these tables will need owner-scoped reads) would have silently exposed FCM tokens and per-device delivery history to the public anon key. Both policies reformulated as `restrictive`; the validator now asserts the policy *form* from `pg_policy.polpermissive`, since all seven row-count checks passed identically before and after. **Same latent weakness found on 10 pre-existing production tables** — recorded, not changed. |
| calling the device RPCs as `authenticated` (`dry-run-device-rpc.mjs`, new) | `digest()` lives in the **`extensions`** schema (pgcrypto); `encode()` is in `pg_catalog` and `gen_random_uuid()` is in both. `upsert_device_registration` and `revoke_device_registration` pinned `set search_path to 'public'`, so their unqualified `encode(digest(...))` call could not resolve. Proven by calling the RPCs as `authenticated`: **`42883: function digest(text, unknown) does not exist`**. | **device registration would have failed for every real user, on every platform** — the entire native funnel dead on arrival, with nothing in the DDL dry-run or any test suite to show it: creating a function never executes its body, so a broken body is invisible until it is called. Fixed by adding `'extensions'` to those two functions' `search_path`; neither needs it for `gen_random_uuid`, which resolves from `pg_catalog`. |
| calling the revoke RPCs as `authenticated` (same script) | all three revocation paths (`revoke_device_registration`, `revoke_all_device_registrations`, `mark_device_registration_expired`) deliberately blank the raw token with `token = ''`, but the table's `device_registrations_token_len` CHECK required `char_length(token) between 16 and 4096`. Proven by calling them: **`23514: violates check constraint "device_registrations_token_len"`**. | **every revocation failed.** Sign-out and account-switch - the two paths these RPCs exist for - would raise, and a revoked device would keep receiving pushes. Fixed by allowing the empty string, safe because the provider read filters to `revoked_at is null and status = 'active'` and the sender drops empty tokens. Re-asserted via `drop constraint`/`add constraint` so an already-applied database converges on re-apply. |
| behavioural validation of the fan-out and its triggers (`dry-run-fanout-behaviour.mjs`, new) | the first version of the trigger assertions compared `updated_at` before and after an UPDATE **within one transaction** and reported both `touch_*_updated_at` triggers broken. The triggers were correct: `now()` is **transaction-constant** (equal to `transaction_timestamp()`, provably not advancing across `pg_sleep` inside a transaction), so `updated_at = now()` re-wrote the value already present. | **a test that could never pass** - worse than no test, because the natural "fix" is to delete it, losing real coverage of both triggers while it libels correct code. Rewritten to park `updated_at` in the past and assert the trigger pulls it forward to the transaction clock. Same class as the fixture-only drift gate: a gate whose failure condition is unreachable proves nothing. The fan-out itself was **verified correct**, not corrected. |
| executing the last two function bodies (`dry-run-provider-config.mjs`, new) | `expire_stale_push_queue` requires **both** `attempts >= 5` **and** age > 72h, but nothing can produce such a row: `process_push_queue` sets `status='failed'` the moment `attempts + 1 >= 5`, and the Edge Function's retry path writes `status='pending'` **without incrementing `attempts`** and only against `.eq('status','pending')`. Every route a row can travel exits at `failed`. Verified live: the queue holds only `sent`/`skipped`; no row has ever had `attempts >= 5`. | **the sweep is dead code.** A genuinely exhausted row would sit `pending` forever, retried indefinitely by `process_push_queue`, which has no maximum age at all - so the migration header's "maximum notification age" ceiling is **not implemented by any live path**. The ledger's equivalent (`expire_stale_notification_deliveries`) is age-only and *is* reachable, so the two did not actually mirror each other. The function itself is correct and mutation-tested; the doc's claim that it closes the ceiling was not. |
| executing the FCM adapter (`fcm-adapter.test.ts`, new **permanent** gate) | `apns-priority` was `"10"` for `priority === "high"`. **Apple:** *"It is an error to use this priority for a push notification that contains only the `content-available` key."* **FCM REST:** *"When sending payloads containing only data fields to iOS devices, only normal priority (``apns-priority: 5``) is allowed."* Because the adapter deliberately omits the top-level `notification` block, **every** payload it builds is data-only. | `BadPriority` on iOS — the push is rejected outright. Blast radius is the worst possible: the only two `TYPE_PRIORITY: "high"` entries are `SECURITY` and `ACCOUNT_UPDATE`, so the two most security-critical notification types in the product are exactly the ones that would have failed. Dormant today, which is *why* it survived review and `deno check`: a wrong **value**, not a wrong structure, so nothing static can see it. Fixed to `"5"` unconditionally; `android.priority` carries the high-priority intent instead. Three assertions pin it; all three fail on revert. |
| executing the FCM adapter (same gate) | `apns-push-type` was never sent at all. It is required on watchOS 6+ (Apple: `MissingPushType`) and must agree with the payload; a `content-available` push with no alert is a `background` push. | second, independent reason iOS delivery would have been rejected the moment native push was switched on. Fixed to `"background"`; one assertion pins it and fails on removal. |
| executing `public/sw.js` (`sw-execution.test.ts`, new) | `isAllowedUrl` had never been executed: `sw-routes.test.ts` parses `ALLOWED_ROUTES` from the source and **mirrors** the matching rule (its own header admits this), leaving the host branch, the protocol check, the `//evil.com` resolution and the `try`/`catch` unexercised. | a **blind spot rather than a live defect**, but on the FINAL gate: this is what actually decides where a notification lands, and its failure mode is a silent redirect to a valid fallback page. The apex/www fix (defect A) lives inside this function, so the most user-visible fix in the work was covered only by a mirror. Now executed via `new Function("self", ...)` against the verbatim source; 5 mutations caught. The mutation run also exposed a **vacuous assertion in the new test itself** (it claimed `sw.js` lowercases the host, which `new URL()` already does) - retitled to assert the outcome, annotated with what mutation E proves is load-bearing. |
| adversarially attacking the SSRF allowlist (`push-endpoint-adversarial.test.ts`, new) | the guard had **7 assertions**, all enumerating cases its author had already considered. Attacking it instead (33 malformed destinations, 8 real services) found **two factually wrong assertions - both in the new gate, not the code**: `https://fcm.googleapis.com\@evil.com/x` and `https://@fcm.googleapis.com/x` were asserted refused but resolve to hostname `fcm.googleapis.com` (the `\` becomes a path separator; empty userinfo is dropped), so `ok: true` is correct. | the control itself was sound - which the mutation run confirms, 7/7 caught. What was defective was the *model*: two attacks that do not attack anything. A security gate quietly asserting a false mechanism is worse than no gate, because the next reader trusts it. Rewritten to pin the resolved destination (the value `fetch()` actually uses), with the genuine contrast case (`https://fcm.googleapis.com@evil.com/x` → host `evil.com`) asserted as `has_credentials`. |
| reviewing the sender's auth path (`timing-safe-auth.test.ts`, new) | `send-push/index.ts` compared the **service-role key** and the rotating **dispatch secret** with `===` - a short-circuiting compare, i.e. a byte-by-byte oracle for a secret that bypasses RLS, over an HTTP-reachable function. The repo already uses constant-time compares in ~10 places (`bunny-cleanup/index.ts`, the admin proxy and Actions, the MFA-ticket and webhook routes, `totp.ts`), several with comments naming this exact risk. | a genuine side channel on the highest-value secret in the surface, and a **deviation from the codebase's own convention** - which is how it survived: a reviewer seeing `===` had no reason to expect that a pattern they would recognise elsewhere was missing here. Fixed by extracting `timing-safe.ts` and routing both comparisons through it. The extraction also makes the auth path testable for the first time, since `index.ts` cannot be imported (`serve()` + module-scope `Deno.env`). |

---

## Rejected / Deliberately Not Done

| Considered | Why not |
|---|---|
| Extract Web Push into `providers/web-push.ts` | Pure churn on the one path currently working in production, for zero behavioural gain. The FCM adapter is isolated; the Web Push loop stays inline. |
| Use the Expo Push Service as an additional provider | Adds a third-party hop between the engine and FCM with no benefit, since the native stack is Expo development builds with React Native Firebase (direct FCM). |
| Rebuild `Notification.type` as a Postgres enum | It is `text` and live values are mixed-case. An enum would require a migration for every new type and would reject existing rows. A normalising registry is the right layer. |
| Denylist private IP ranges in the subscribe route | Denylists lose to new address spaces; the allowlist is correct by construction and verified against live traffic. |
| Add a Vercel cron for the queue | Crons are Hobby-tier (each ≤ once/day) and `npm run verify:crons` enforces it. `process_push_queue` already runs via pg_cron every 2 minutes. |
| Make the FCM adapter throw on misconfiguration | Would break Web Push for every user. Dormant-and-silent is the only safe failure mode. |
| Apply the migrations | User decision: write, do not apply. |

---

## Unimplemented / Deferred (with reasons)

| Item | Status | Reason |
|---|---|---|
| Native client (`device_registrations` producers) | **Implemented (Expo app exists)** | `apps/mobile/` exists (Expo SDK 56 / RN 0.85.3) and calls `upsert_device_registration`, `revoke_device_registration`, `revoke_all_device_registrations` (see `apps/mobile/src/features/notifications/deviceRegistration.ts`). Real-device FCM delivery remains unverified (no Firebase project); the adapter is dormant. |
| FCM/APNs **real-device** delivery | **Never verified** | No Firebase project, no Apple Developer configuration, no service account. The adapter is written and dormant; **provider acceptance must not be equated with user-visible delivery.** Zero native devices exist. |
| Admin notification console | Deferred (Plan 2/3) | No admin UI work in Plan 1. `notification_configuration_health()` is the server-side hook it will read. |
| Campaigns / scheduled sends | Deferred (Plan 2/3) | Out of Plan 1 scope. |
| Rebuilding the per-device ledger in the sender's claim path | Not implemented | The ledger RPCs (`claim_notification_deliveries`, `complete_notification_delivery`) exist and are tested by dry-run, but no worker calls the *lease* path yet. The sender writes non-leased outcomes. The leasing columns are additive and unused until a worker opts in. |
| `expire_stale_*` sweeps on a schedule | **Scheduled** | Migration `202610310006` Part B wires both sweeps on pg_cron (daily 05:10 / 05:20). No Vercel cron is used (see Follow-Up 3). |
| Engagement events beyond `sent` (shown/opened/clicked for native) | Not implemented | Requires a native client to emit them. |

---

## API Surface Audit (2026-10-31)

Every live notification/push route was read end-to-end, not sampled. Verdicts:

| Route | Verdict |
|---|---|
| `GET /api/notifications` | OK — `clampLimit`, cursor split, enriched RPC falls back on `PGRST202`, `no-store` |
| `PATCH /api/notifications` | **comment corrected** (see defects); guard itself was already correct |
| `GET /api/notifications/unread` | OK — auth, rate limit, `no-store` |
| `POST /api/notifications/track` | **FIXED** — 500 → 404 for unreachable rows; oracle closed |
| `POST /api/push/subscribe` | **FIXED** (earlier) — endpoint allowlist |
| `POST /api/push/unsubscribe` | OK — auth + `revoke_push_subscription` scoped by `auth.uid()` |
| `GET /api/push/vapid-public-key` | OK — env-first, auth-gated DB fallback, `no-store` |
| `GET|POST /api/push/preferences` | **FIXED** — GET now `no-store` |

Also checked and dismissed:

- **`/api/push/status` and `/api/push/test` are empty directories**, not routes. Both were deleted in `f0a36a82` (TODO-001..021 sweep) and leave empty dirs behind. No caller anywhere in `src/`, `apps/admin/` or `public/sw.js` references them. Left alone — removing them is unrelated churn.

### An earlier reasoning error, recorded

The GUID filter in `PATCH /api/notifications` reads as though someone believed `Notification.id` is a `uuid`. It is `text`. The original BUG-023 comment asserted the uuid belief outright, and this audit initially suspected the filter was dropping legitimate ids whose type was `uuid`.

That suspicion was **wrong, and checking is what showed it**: `GUID_PATTERN` is `/^[a-zA-Z0-9-]{8,64}$/` — a charset window, not a UUID shape — and 140/140 live ids are 36-char UUIDs. Nothing is dropped. The filter is defensible; only its stated reason was false, so the comment was corrected and the guard left in place. Recorded because "I found a bug" that turns out not to be one is only useful if the negative result is written down too.

---

## Evidence

| Gate | Command | Result |
|---|---|---|
| Notification tests | `npx vitest run src/lib/notifications/ src/app/api/notifications/` | **262 passed / 11 files** |
| Full suite (root) | `npx vitest run` | **150 files passed, 1333 tests passed, 0 failures** |
| Full suite (admin) | `npm test` (second invocation) | 3 files failed / 19 passed; 9 tests failed / 222 passed — **all in concurrent rate-limit WIP**, see below |
| Typecheck | `npm run typecheck` | **exit 0** |
| Lint | `npm run lint` | **0 errors** (91 pre-existing warnings, none in new files) |
| CSS gate | `npm run verify:css` | 31 stylesheets clean |
| Illustration gate | `npm run verify:illustrations` | 1031 files clean |
| lib-fork gate | `npm run verify:lib-fork` | 36 modules, **0 drifted** |
| Edge Function | `npx deno@2.9.6 check index.ts` | **exit 0** |
| Service worker | `node --check public/sw.js` | **exit 0** |
| Migration dry-run | `node scripts/dry-run-migrations.mjs <6 files>` | **all PASS**, applied twice, DB unchanged |
| Ledger behaviour | `node scripts/dry-run-ledger-behaviour.mjs` | **25/25 assertions held** against real Postgres, rolled back, DB unchanged - found defect 15 |
| Fan-out + triggers | `node scripts/dry-run-fanout-behaviour.mjs` | **15/15 assertions held**; proves the `fcm_enabled` fail-closed gate and both touch triggers; 2 mutations caught |
| Provider config + queue sweep | `node scripts/dry-run-provider-config.mjs` | **17/17 assertions held**; sentinel scan proves no key material leaks; 4 mutations caught |
| RLS behaviour | `node scripts/dry-run-rls-behaviour.mjs` | **8/8 checks failed closed**, asserts policy *form* - found defect 16 |
| Device RPCs called as `authenticated` | `node scripts/dry-run-device-rpc.mjs` | **19/19 checks held**, rolled back, DB unchanged - found defects 17 and 18; executes the four device RPCs plus both provider functions as real roles |
| FCM adapter (permanent) | `npx vitest run src/lib/notifications/fcm-adapter.test.ts` | **20/20 passed**, 0 network calls, no Firebase needed; RS256 signature verified against the matching public key; 3 mutations caught - found defects 21 and 22 |
| Service worker execution (permanent) | `npx vitest run src/lib/notifications/sw-execution.test.ts` | **18/18 passed** - evaluates the real `public/sw.js` (not a mirror): apex↔www, lookalike hosts, protocol, boundary, and array agreement; 5/5 mutations caught, `sw.js` restored byte-identical |
| SSRF adversarial (permanent) | `npx vitest run src/lib/notifications/push-endpoint-adversarial.test.ts` | **58/58 passed** - 33 malformed destinations refused, 8 real push services accepted, reason codes and no-echo pinned; 7/7 mutations caught, both directions |
| Timing-safe auth (permanent) | `npx vitest run src/lib/notifications/timing-safe-auth.test.ts` | **20/20 passed** - every single-character mutation refused, long shared prefixes refused, empty secret fails closed, raw secret rejected; 5/5 mutations caught, `timing-safe.ts` restored byte-identical |
| Live auth equivalence (temporary, deleted) | real `isAuthorizedBearer` against the **real** `push_dispatch_secret` (64 chars) | correct token accepted; last-char mutation, 32-char prefix and bare secret rejected; empty secret fails closed. Secret never printed - booleans only. Proves the fix preserves the live dispatcher path rather than only synthetic behaviour |

### Caveats on the full-suite lines — stated plainly

`npm test` = `vitest run && vitest run --config apps/admin/vitest.config.ts`. The **root** invocation is fully green. The **admin** invocation is not, and the failures are not mine. The final run was decomposed rather than summarised, because the difference between "3 files failed" and "which 3, and do they pass alone" is the whole question.

**1. Root suite: `150 files passed (150)`, `1333 tests passed (1333)` - zero failures.** The count has moved during this session for two distinct reasons, and it is worth separating them. This work added three permanent gates (FCM adapter, 20; sw.js execution, 18; SSRF adversarial, 58) and one file of assertions to an existing route (9), which accounts for the file and test growth from the original `146 files / 1217 tests`. Separately, the concurrent rate-limit WIP is editing existing test files mid-session (untracked or uncommitted in `src/lib/` and `apps/admin/`; the user asked me to leave it in place), so some movement is not attributable to this work. Both files and tests are reported as **observed** rather than as first recorded. An earlier contended run had produced a collection-only vitest worker IPC timeout in the untouched `src/features/products/productDetail.test.ts` (it passes in isolation, 10/10) and four React `act()` flakes that all passed in isolation (262/262). Neither reproduced in the final run — consistent with environment contention rather than defects, but recorded here rather than quietly dropped.

**2. Admin suite: 3 files red — 2 are contention flakes, 1 is genuine WIP breakage. Split by re-running each in isolation.**

| File | In HEAD? | Contended | Isolated | Verdict |
|---|---|---|---|---|
| `apps/admin/src/app/(panel)/deals/page.test.tsx` | yes | 2 failed | **passes (11/11 with the next file)** | **flake** — `TestingLibraryElementError`, the classic symptom of a slow render under CPU starvation |
| `apps/admin/src/lib/rate-limit-enforcement.integration.test.ts` | yes | collection error, `[vitest-worker]: Timeout calling "fetch"` | **passes** | **flake** — a runner IPC timeout before any test body ran |
| `apps/admin/src/app/(panel)/security/rate-limits/page.test.tsx` | **no** (`??` untracked) | 7 failed | **5 failed** | **genuine**, in that file's own in-flight work |

The first two are flakes: they pass alone and fail only under the contention of two suites competing for the same machine. The third genuinely fails on its own merits, and it is **untracked** — it is part of the concurrent rate-limit work the user explicitly instructed me to leave in place and work alongside.

**Evidence that none of the three is mine:**

- **My change set contains zero `apps/admin/` files.** Every `apps/admin` path in `git status` belongs to the concurrent rate-limit branch.
- All three failing files contain **zero** references to `notification`, `send-push`, `fcm_enabled`, `device_registrations` or `notification_deliveries`.
- The genuinely-failing file imports only `vitest`, `@testing-library/react` and its own sibling `./page` — it cannot reach anything this work wrote.

So the failures are reported, attributed, and **not fixed**: repairing another agent's in-flight work would be out of scope and would likely conflict with it. This is the state the user asked for (additive, alongside the WIP).

**Production was verified untouched after all work.** Live counts before and after are identical:

| Metric | Value |
|---|---|
| `push_delivery_queue` pending / failed / dead | 0 / 0 / 0 |
| Active push subscriptions | 3 |
| `Notification` rows | 140 |
| `notification_events` `sent` rows | 110 |

No schema change persisted: `device_registrations` and `notification_deliveries` still absent, `Notification."actorId"` and `push_delivery_queue.claim_token` still absent, zero `fcm_enabled` rows.

**Not run:** `npm run test:visual` — no rendered surface changed (edits are confined to `src/lib`, `supabase/functions`, a server API route, a service worker, and docs). If a snapshot had changed that would be a finding, not a baseline to update.

---

## Reconciliation (2026-11-14, EGM consolidated review)

This section records corrections and clarifications made in response to the consolidated review of this plan. Where a statement below conflicts with a statement elsewhere in this document, **this section wins**.

- **M8 / cross-references:** "See §7", "See §4", and "ARCHITECTURE §7, Defect F" refer to `docs/notifications/ARCHITECTURE.md` (not this document); Defect F is the permissive-RLS finding. The "unified notification platform request" referenced in the Spec line is an external document not stored in this repo; its Part numbers are intents, not file references.
- **M13 / task labels:** the drift test (`edge-mirror.test.ts`) is created in Task 5; Task 6 (FCM adapter) does NOT create it. "caught by the Task 6 drift test" in Task 9 should read "Task 5".
- **M10 / duplicate file ownership:** `providers/fcm.ts` is authored in Task 6 (substantive); Task 5's file list should not re-list it. Task 5 owns the mirrors; Task 6 owns the FCM adapter.
- **M14 / scope anchor:** Parts 2/8/19/21/22 are deferred because they are the native-client, campaigns, and admin-console surfaces — none of which existed at plan time (native app exists now; see Unimplemented/Deferred).
- **M15 / new columns purpose:** `actorId`/`route`/`expiresAt`/`dedupeKey`/`collapseKey`/`schemaVersion` (0001) are consumed as follows: `actorId` = producing actor; `route` = pre-resolved deep link (null ⇒ derive from type+data); `expiresAt` = push-worthiness/retention window; `dedupeKey` = event-equivalence key (kept additive; no consumer yet — see N3); `collapseKey` = provider collapse/group id for FCM; `schemaVersion` = payload version (currently "1").
- **M16 / defect→file mapping:** defect 18 (token-length CHECK) resolved in `202610310002`; defect 23 (`timing-safe.ts`) extracted into `supabase/functions/send-push/timing-safe.ts`; RLS `restrictive` reformulation in `202610310006` Part A.
- **M17 / channel label:** the sender emits one `sent` entry per channel: web pushes are labelled `web`, native calls `ios`/`android` (per device), not per recipient.
- **M21 / tsconfig:** `allowImportingTsExtensions: true` is set at the app root solely so `edge-mirror.test.ts` can import Deno-style edge files; reverting it breaks `typecheck`. It is pinned with an explanatory comment in `tsconfig.json`.
- **N1 / assertion count:** Task 1 step 4 "all 7 assertions" is stale — the step has 8 assertions (8 expects), matching step 1.
- **N2:** "labelled `ios` as `android`" should read "labelled `ios` or `android`".
- **N3 / `dedupeKey`:** no consumer in this plan — it is an additive column for a future dedupe sweep; do not build against it yet.
- **N4 / search_path:** device RPCs intentionally include `'extensions'` (pgcrypto `digest()`); the house rule "use `SET search_path TO 'public'`" has this documented exception.
- **N5:** "executing the last two function bodies" refers to `expire_stale_push_queue()` and `notification_configuration_health()` in `dry-run-provider-config.mjs`.
- **N6:** "before and after are identical" evidence rows show only "after" values; the identical-before claim is asserted from live counts recorded at run time (production verification section).
- **N7 / `fcm_enabled` gate:** the fail-closed gate lives in `send-push/index.ts` (sender); the fan-out dry-run proves it; the provider-config dry-run verifies the config surface. The attribution in the evidence table ("proves the gate") refers to the fan-out run.
- **N8:** `POST /api/push/subscribe` "FIXED (earlier)" predates this plan (the allowlist fix landed before 2026-10-31); it is listed for completeness.
- **N12 / `test:visual`:** not run — no rendered surface changed; waiver documented in Evidence. If any UI change lands, run it before ship.
- **N13 / change set:** all work sits uncommitted alongside the rate-limit WIP (23 modified + 9 untracked); this plan mandated no commits. Apply the migrations and commit the notification-engine slice as a bounded change set before promotion.
- **N14:** full code listings inside tasks are intentional for agentic execution; keep them, but prefer interface-level descriptions as the authoritative contract.
- **N15 / reuse:** if `backoffSeconds` in `delivery-states.ts` diverges from `src/lib/retry.ts`, prefer reusing the existing module; current duplication is accepted (edge mirror cannot import `src/`).
- **N16 / route allowlist copies:** three copies (`src/lib/notifications/routes.ts`, `send-push/urls.ts`, `sw.js`) are drift-tested, not codegen'd. Consider generating `sw.js`'s copy at build/pre-commit time in a follow-up.
- **N17 / subscription counts:** "10 production subscriptions" (Task 4 reconnaissance) vs "3 active" (Evidence) are two observations at different times; the allowlist decision does not depend on the count.

## Follow-Ups Required Before This Ships

1. **Rotate ALL THREE surfaced production secrets** — `vapid_private_key`, `push_dispatch_secret`, and the Discord `alert_webhook_url`. Each surfaced in tool output during reconnaissance and must be treated as compromised regardless of how it was handled.
2. **Apply the six migrations** (including `202610310006`) in filename order (dry-run validated). They are additive and idempotent. The 0006 sweep scheduling and restrictive-RLS reformulation are part of this work — see the File Structure note.
3. **No Vercel cron.** If a notification sweep is ever scheduled, use pg_cron (as `process_push_queue` does) or move to Pro; `npm run verify:crons` will otherwise reject the deploy.
4. **Device-level verification is still owed** before any claim that native push works. Configure Firebase, register a real device, and confirm a user-visible notification — provider acceptance (HTTP 200 from FCM) proves only that FCM accepted the message.
5. ~~**Reformulate the 10 pre-existing `permissive` deny policies as `restrictive`**~~ — **DONE in migration `202610310006` Part A.** This follow-up is superseded; do not re-do it. (Original context: found while fixing the same defect in the two new tables — ARCHITECTURE §7 Defect F, `docs/security/NOTIFICATION_SECURITY.md`.)
6. ~~**Reach the queue's maximum-age ceiling, or drop the claim.**~~ — **DONE in migrations `202610310005` + `202610310006`.** `expire_stale_push_queue` is now the-only (age-based) and is scheduled on pg_cron (05:20 daily); the maximum-age ceiling is implemented on both the ledger and queue sides. This follow-up is superseded — do not re-schedule or re-add an attempt ceiling.
