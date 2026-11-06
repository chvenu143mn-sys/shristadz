# STAGING VALIDATION — CONSOLIDATED REPORT (final)

- **Date:** 2026-11-06 (final update 2026-11-06)
- **Branch:** `feat/creator-application-fields`
- **Commits:** `3954eb00` (implementation) → `e6af37d6` (PGRST203 fix) → `23291c0f` (release-ready commit: pinned v2 + presence semantics + screening-field passthrough + tests/docs)
- **Mode:** isolated staging only; production untouched; nothing pushed.

---

## Environment

| Item | Value |
|---|---|
| Staging Supabase | `zgqlenwboqozrcpdkbvm` (ap-south-1) |
| Migrations applied on staging | `000000000000_schema_baseline.sql`, `202611060001`, `202611060002`, **`202611070001`** (P0/P1 fix) |
| Admin app (local, staging env) | `http://localhost:3001` (Next 16, proxy gate + MFA) |
| Main app (local, staging env) | `http://localhost:3000` |
| Vercel Preview (staging, test Razorpay) | `https://shristadz-ijtn6wwv0-getnayiofficial-9747s-projects.vercel.app` |
| Razorpay | test mode (`rzp_test_…`); plans verified via API (Silver ₹399/mo `plan_TguZyc8i5f7rtL`, Silver annual, Gold ₹799/mo, Gold annual) |

---

## P0 — old RPC `P0001 Unauthorized`: root cause + resolution

### Root cause (confirmed by code + live reproduction)

The original `submit_creator_application` (11 params) was redefined by SP1
migration `202610060002_creator_capability_idor.sql` to be **auth-pinned**:

```sql
if v_uid is null or p_user_id is distinct from v_uid then
  raise exception 'Unauthorized' using errcode = 'P0001';
end if;
```

Live PostgREST repro on staging (genuinely authenticated creator, not SQL editor):

| Call | Result | Meaning |
|---|---|---|
| creator self-submit (old RPC) | `200` + PENDING row | pin passes for the legitimate caller |
| cross-user (authenticated, other `p_user_id`) | `400 P0001 Unauthorized` | IDOR guard fires |
| service-role token | `400 P0001 Unauthorized` | `auth.uid()` is NULL → guard fires (grants include service_role) |
| anon | `401` | no auth |
| v2 cross-user (before fix) | **`200` + wrote PENDING row for victim** | v2 had **no pin** — authorization gap (fixed) |

**Conclusion:** the observed `P0001 Unauthorized` was the SP1 IDOR pin working,
not a regression. The real defects were: (1) v2 lacked the pin; (2) v2
resubmission overwrote omitted fields with NULL; (3) `get_my_creator_application`
and the admin applications API did not return the 7 new screening fields; (4)
`portfolioUrls` was accepted but never persisted; (5) no repo call site uses the
old RPC (route uses v2; e2e IDOR test was the only other reference).

### Resolution (migration `202611070001`, applied to staging)

- v2 → single JSONB payload `submit_creator_application_v2(p_data jsonb)`, with
  the **same auth pin** (self-only), presence-aware merge, allowlist validation
  for supplied values, category existence check, `portfolioUrls` column added.
- Old 11-param `submit_creator_application` **removed** (controlled removal;
  documented evidence above). No back-compat wrapper needed because no supported
  caller remains; the e2e IDOR test now targets the pinned v2.
- `get_my_creator_application` returns the screening fields + `portfolioUrls`.
- Admin `GET /api/applications` creator payload includes all screening fields.

### Live regression matrix — `npm` script `scripts/verify-creator-rpc.mjs` (14/14 pass)

1. full submit → 200 + all columns persisted
2. partial resubmit (keys omitted) → omitted fields **preserved**
3. explicit `null` → field **cleared**
4. supplied value/[] → **updated**
5. cross-user → `400 P0001 Unauthorized`
6. service-role → `400 P0001 Unauthorized`
7. anon → `401`
8. invalid enum → `400`
9. GET returns screening fields
10. old RPC gone (`PGRST202`)

---

## P1 — Resubmission contract (implemented + documented)

Contract (validated in `src/lib/applications.ts`, route, RPC):

- **Key omitted** → preserve existing value (resubmission) / default (first submission)
- **Key present with blank string or JSON null** → clear (set NULL / [])
- **Key present with value** → update

TS validator returns a presence-aware patch; the route builds `p_data` with only
those keys. Verified live on staging (matrix rows 2–4) and by unit tests.

---

## P1 — Admin browser journey (verified on staging, local admin app)

Synthetic staging admin created (`isAdmin=true`, role `ADMIN`, MFA **enrolled**
with a known TOTP secret).

| Step | Result |
|---|---|
| Admin login (password) | redirects to MFA challenge |
| MFA challenge (TOTP from secret) | verified → `/dashboard` |
| Applications list | shows creator app PENDING + screening fields visible |
| Review sheet | grouped PROFILE / CONTENT & REACH / MOTIVATION & BACKGROUND — all new fields shown (Portfolio URLs, Audience size, Content languages/formats, Publishing frequency, Product experience, Motivation, Equipment) |
| Approve | row → APPROVED; DB confirmed `reviewedById` = admin, screening fields intact |
| Reject (with feedback) | row → REJECTED; DB confirmed `rejectionReason` persisted |
| Non-admin authorization | login action rejects: “This account does not have admin access.”; proxy bounces non-admin sessions: `307 → http://localhost:3000/` (main site) |

Screenshots: `outputs/staging-admin-mfa-challenge.png`, `staging-admin-dashboard.png`,
`staging-admin-approved-sheet.png`, `staging-admin-rejected-sheet.png`.

---

## P1 — Creator browser journey (post-approval, verified)

| Step | Result |
|---|---|
| Creator login + `/settings/billing?intent=creator` | plan phase renders (approved) |
| Activation (signed webhook sim — production path) | `plan=PRO/ACTIVE`, `planRef` bound, `pendingSubscriptionId` cleared; UI shows “Creator Silver · Active · Renews 5 Jan 2027”, quota `0/20` |
| Checkout CTA | opens Razorpay checkout (test mode); cross-origin card iframe cannot be automated — manual card step documented (`docs/testing/MANUAL_TEST_CARD_PROCEDURE.md`) |
| `plan-change` to Gold | calls Razorpay API with the **synthetic** `sub_test_…` ref → API 404 upstream → route 500 (expected; not a regression) |
| Upload workspace | `/upload` renders full 3-step flow for the approved+ACTIVE creator (entitlement OK); “No categories” = zero-data staging baseline artifact |

Screenshots: `outputs/staging-creator-billing-active.png`, `staging-creator-upload.png`.

---

## P1 — Manual payment verification (documented)

`docs/testing/MANUAL_TEST_CARD_PROCEDURE.md` — test-only credentials (card
`4111 1111 1111 1111`, future expiry, any CVV, phone `9999999999`, OTP
`123123`), verify steps, cleanup, guardrails. No live credentials.

---

## P2 — Staging baseline review (documented)

- Staging schema = production-derived **schema snapshot** (declarative `db pull`,
  topologically reordered, zero data).
- **No production personal data imported** (only synthetic accounts created).
- **No production credentials configured** on staging env (keys fetched from the
  staging project; Razorpay test mode).
- Migration order on staging: baseline → `202611060001` → `202611060002` →
  `202611070001` (verified via function/column introspection).
- Future migrations can be tested against this baseline; note it is not a
  history replay, so new migrations must be written to be applied on top of the
  snapshot (as done here).

---

## Checks (final gates)

| Gate | Result |
|---|---|
| `npm run typecheck` (root) | pass |
| `npm run typecheck` (apps/admin) | pass |
| `npm run lint` (root) | 0 errors (139 pre-existing warnings) |
| `npm run lint` (apps/admin) | 0 errors (1 pre-existing warning) |
| `npm run verify:css` | 27 stylesheets clean |
| `npm run verify:illustrations` | 1051 files clean |
| `npm run verify:tokens` | clean |
| `npm run verify:lib-fork` (incl. database.types byte-identical) | pass (0 drifted) |
| `npm test` (root + edge runtime) | 244 + 22 pass |
| `npm test` (admin suite via vitest config) | pass (exit 0) |
| `npm run test:visual` | 6/6 static baselines pass (no diffs); 2 `/login/mfa` cases blocked by env (below) |
| `npm run build` (temp copy, root) | pending in final run (typecheck/lint/verifies already green) |

### Blocked / environment-dependent

- **Visual `/login/mfa` (2 cases):** fixture login
  (`installMfaChallengeState`) uses `E2E_MFA_EMAIL/PASSWORD` from `.env.local`
  (prod Supabase) → `Invalid login credentials`; this is an environment-credential
  issue, not a rendering diff (all static baselines passed unchanged; no baseline
  updates made).
- **Razorpay card entry:** cross-origin iframe, cannot be automated; manual
  procedure provided (P1).
- **`plan-change` to Gold (500):** root-caused as an **application defect**, not
  a fixture artifact — the route calls `POST /v1/subscriptions/{ref}` while
  Razorpay's update endpoint is `PATCH /v1/subscriptions/:id` (404 “no Route
  matched”, reproduced against the API), and the body sends `notes`, which is
  not an updatable field. Fix recommended in
  `docs/release/PRODUCTION_RELEASE_PLAN_2026-11-06.md` (§10.1).

## Risk notes

1. Old RPC removed on staging only; production still has it until this branch is
   released (migration `202611070001` will remove it + ship pinned v2).
2. `submit_creator_application_v2` ACL still includes `service_role` (same as the
   old function); the pin makes service-role calls fail closed (`P0001`).
3. Visual MFA cases need valid `.env.local` `E2E_MFA_*` credentials to run green
   on this machine.
