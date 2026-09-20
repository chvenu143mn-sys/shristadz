# IMPLEMENTATION PLAN — Getnayi

Priorities were assigned **after** verifying the supplied findings. Several reported
P0 items were refuted (see `FINDINGS_VERIFICATION.md`); the plan reflects reality.

## P0 — Correctness & reproducibility

| ID | Task | Status |
|---|---|---|
| P0-1 | Reproduce `get_my_auth_profile` + `find_user_by_plan_ref` in a migration | **Done** — `202609200001_reproduce_missing_rpcs.sql` |
| P0-2 | Correct AGENTS.md admin-middleware / redirect / version claims | Pending |
| P0-3 | Runtime-verify admin auth chain (needs dev server + seeded admin) | Blocked |

## P1 — Explicit removals (owner-mandated)

| ID | Task | Status |
|---|---|---|
| R-1 | Remove creator-earnings: drop `creator_earnings`, `creator_100`, `get_creator_earnings_summary` | Pending |
| R-2 | Remove earnings from `get_video_analytics` output (drop `earningsPaise`) | Pending |
| R-3 | Remove creator-profile earnings fetch + UI | Pending |
| R-4 | Remove admin earnings page + API + sidebar link + audit type | Pending |
| R-5 | Remove affiliate click tracking: delete `/api/r/affiliate`, clean `open-store.ts` | Pending |
| R-6 | Remove `creator_affiliate` feature flag | Pending |
| R-7 | Remove ROI/eCPM earnings estimates from pricing + billing | Pending |
| R-8 | KEEP disclosure labels (`isAffiliate`), KEEP non-monetary referrals | — |

## P1 — Product gaps

| ID | Task | Status |
|---|---|---|
| P1-1 | Product Q&A UI (API exists, no UI) | Pending |
| P1-2 | Push subscription endpoint validation (URL + https + key shape) | Pending |

## P2 — Deferred

| ID | Task | Status |
|---|---|---|
| P2-1 | Watch history / continue-watching surface | Pending |
| P2-2 | `/admin*` redirect activation (dormant by design) | Pending |
| P2-3 | CSP nonce architecture (remove `unsafe-inline`) | Pending |
| P2-4 | Sponsored content / brand partnership research | Research only |
| P2-5 | Live-streaming provider research | Research only |

## Testing gate (every workstream)

Loop A reproduce → Loop B implement → Loop C regression → Loop D adversarial → Loop E final.
See `docs/testing/PLAYWRIGHT_TEST_PLAN.md`.

## Sequencing

1. P0-1 (done) and its migration test
2. R-1..R-7 removal (owner-mandated, highest business value)
3. P1-1, P1-2
4. Verification: typecheck + lint + unit + Playwright + build
5. Documentation + report
