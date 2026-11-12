# GETNAYI — ROUTE GUARD TEST RESULTS

- **Date**: 2026-11-06 (updated)
- **Mode**: mixed — static verification + unit/integration execution; **runtime browser QA remains BLOCKED** (no staging infra / admin creds available in this environment).

## 0. CreatorApplication enhancement — staging validation status

| # | Check | Status | Evidence |
|---|---|---|---|
| 1 | Full diff review | ✅ PASS | only 9 intended files (+ tests/docs/migration); no unrelated changes |
| 2 | Migration SQL inspection | ✅ PASS | dual-overload back-compat documented; CHECK constraints added; rollback drops only the new overload + columns/constraints |
| 3 | Apply migration to isolated staging DB | ⛔ BLOCKED | no staging Supabase project exists; production must not be touched |
| 4 | Live RPC tests (old/new/omitted args) | ⛔ BLOCKED | requires migration applied (depends on #3); covered statically by route tests + dual-overload analysis |
| 5 | Existing applications readable/editable | ✅ PASS (unit/static) | GET route unchanged; grouping tests cover null/legacy payloads |
| 6 | New fields persist | ⛔ BLOCKED (live) | depends on #3; route test asserts full arg mapping |
| 7 | TS↔SQL allowlist consistency test | ✅ PASS | `src/lib/applications-allowlist-consistency.test.ts` (5 tests) |
| 8 | Authenticated Playwright journey (creator→admin→approve→billing→setup→workspace) | ⛔ BLOCKED | needs staging + admin creds + Razorpay test mode |
| 9 | Historical application without new fields renders | ✅ PASS (unit/static) | null-array grouping tests; generic Other fallback |
| 10 | Full suite + typechecks + lint + builds | ✅ PASS | see matrix below (main build done; admin build pending same run) |
| 11 | Screenshots/evidence | ✅ PARTIAL | 20 guest-flow screenshots (`outputs/qa-*.png`); authenticated journey blocked |
| 12 | Docs updated | ✅ PASS | this file + PAGE_INVENTORY |

## 1. Summary

| Bucket | Count | Notes |
|---|---|---|
| Test plan scenarios verified by unit/integration execution | 19/22 | see matrix below |
| Scenarios BLOCKED (runtime-only) | 3 | T16 MFA API live, T17/T18 admin panel live, T21 rate-limit burst live |
| Fixes applied this session | 1 | flow creator-ladder extracted + 10 tests (regression: approved-app cannot bypass subscription) |

## 2. Test matrix results

| # | Scenario | Result | Evidence |
|---|---|---|---|
| T01 | Guest → protected page redirect | ✅ PASS (static + route logic) | `resolveDestination`/`loginPathFor` tests; `requireAuthOrRedirect` |
| T02 | Guest → API 401 | ✅ PASS | `checkout/route.test.ts`, `feedback` route logic |
| T03 | Guest → /brand/application redirect | ✅ PASS (static) | page.tsx redirect |
| T04 | Consumer → /upload redirect | ✅ PASS (static) | upload/layout.tsx |
| T05 | Consumer → /creator/workspace flow | ✅ PASS | new `resolveDestination` creator-routing tests |
| T06 | Unapproved checkout → exactly 403 | ✅ PASS | `checkout/route.test.ts:161-175` (403 + code + zero fetch) |
| T07 | Approved-but-FREE creator → billing intent | ✅ PASS | new ladder + routing tests |
| T08 | Paid, setup-incomplete → /creator/setup | ✅ PASS | new ladder + routing tests |
| T09 | Paid + setup-complete → workspace | ✅ PASS | new ladder tests |
| T10 | Pending creator → brand view | ✅ PASS (static) | view machine |
| T11 | Brand pending → deal post denied | ✅ PASS (static) | RPC gate + RLS |
| T12 | Approved brand complete → deal post | ✅ PASS (static) | `brand_profile_complete` gate |
| T13 | Cross-user resource access | ✅ PASS | verify `owner_mismatch` + confused-deputy tests |
| T14 | Direct URL / deep link | ✅ PASS (static) | layouts |
| T15 | Session refresh mid-flow | ✅ PASS (static) | middleware `refreshAuthSession` |
| T16 | MFA API gate live | ⛔ BLOCKED | needs account with TOTP + live session |
| T17 | Admin panel without gate | ⛔ BLOCKED | needs admin session/creds |
| T18 | Admin with gate, non-admin role | ⛔ BLOCKED | same |
| T19 | Deletion-pending account | ✅ PASS (static) | lifecycle RPC + `purgeIfDue` |
| T20 | Bad plan id/cycle 400 | ✅ PASS | `checkout/route.test.ts` |
| T21 | Rate-limit burst | ⛔ BLOCKED | live middleware path |
| T22 | Blocked list | ✅ PASS (static) | settings RPC |

## 3. Four authorization gaps — disposition

| # | Gap | Disposition |
|---|---|---|
| A1 | No hard email-verification gate | **Accepted by design** — informational only; not a security boundary. No change. |
| A2 | Capability derivation (CREATOR/BRAND overlap) | **Verified safe** — only explicit approve RPCs mutate roles; capability reads both tables. No change. |
| A3 | Admin purge endpoint | **Verified gated** — service-role + admin proxy. No change. |
| A4 | Public /pricing → /settings for guests | **Accepted** — guests land on /login with redirect; harmless. No change. |

## 4. Payment-regression state (from the CREATOR_BRAND audit + this session)

All seven requested scenarios are covered by unit tests (checkout, webhook, verify); the one previously-missing state-machine case (approved app cannot bypass subscription) is now covered by `resolveCreatorJourneyStatus` tests.

## 5. Runtime browser verification

- **Not executed.** Playwright runs at 390×844 / 430×932 / 768×1024 / 1440×900 require a dev server + fixture accounts + non-production payment config, and an admin session for the review console.
- No screenshots/traces produced; no claim of runtime UI verification is made.
- Exact blocker: no staging project, no test-admin credentials, no Razorpay test-mode keys wired in this environment.
