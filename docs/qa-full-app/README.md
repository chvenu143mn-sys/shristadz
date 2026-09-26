# Getnayi — Full-Application QA Audit

Manual QA / UX / security / performance audit of the whole product, run against the
**real running app** (not source inspection alone) plus the real codebase.

- Main app: Next.js 15 + TypeScript + Tailwind + Supabase, `http://localhost:3110` (see *Environment* below)
- Admin app: `apps/admin/` (Next.js 16) — out of scope for this pass except where it is the only caller of a route
- Date: 2026-09-26
- Branch: `main`

## Method

1. Start from the mandated URL `http://localhost:3110/login?redirect=%2Fupload`.
2. Exercise each phase with **real interaction** — clicks, typing, keyboard tab order,
   network panel, console, and direct database reads — not only automated tests.
3. When a defect is found, root-cause it, fix it, re-run it in the browser, then re-run
   the full gate.
4. Never stop at the first issue; never weaken a gate to make it pass.

## Status legend

| Status | Meaning |
|---|---|
| `VERIFIED` | Exercised manually in the browser / network / DB; behaves correctly. |
| `FIXED` | Defect found, root-caused, patched, re-verified in the browser, gate green. |
| `DEFERRED` | Deliberately not fixed in this pass; reason + what it needs are documented. |
| `UNRESOLVED` | Defect confirmed with evidence, needs a product/owner decision or external action. |
| `NOT RUN` | Phase not yet executed in this pass. |

## Documents

| File | Covers |
|---|---|
| `BASELINE.md` | The completion gate — commands, results, zero-baseline-update proof. |
| `AUTH_SIGNUP_SIGNIN.md` | Phases 2–5: signup, sign-in, session, settings, MFA, sign-out. |
| `FLOW.md` | Phase 8: end-to-end flows walked (onboarding, search, logout, MFA). |
| `PAGE.md` | Phase 7: route/page/API inventory and status sweep. |
| `EMPTY.md` | Phase 9/16: empty states inventory and CTA coverage. |
| `ERROR.md` | Phase 11: error states, 404s, boot/recovery overlay. |
| `LOADING.md` | Phase 12: loading states and performance observations. |
| `RATE.md` | Phase 14: rate limiting — what is enforced and where. |
| `SECURITY.md` | Phase 15: auth guards, session, MFA, headers, secrets. |
| `UIUX.md` | Phases 16/18–20: UI, landmarks, keyboard, responsive observations. |
| `COPY.md` | Phase 17: copy and product claims vs what the backend actually does. |
| `RESPONSIVE.md` | Phase 19/20: viewport matrix. |
| `FEATURE_GAP.md` | Phase 24: features promised by UI but missing/absent/dead. |
| `FIXES.md` | Every fix applied in this pass, with before → after and verification. |
| `PLAYWRIGHT.md` | Phase 27: `test:e2e` and `test:visual` results. |
| `FINAL_REGRESSION.md` | Phase 31: the acceptance run. |
| `REMAINING_ISSUES.md` | Everything still open, with severity and what it needs. |

## Environment notes (reproduction)

- The e2e Playwright config targets `http://localhost:3000` with
  `reuseExistingServer: true`; the visual config targets `:3110`. Start the matching
  server **before** running the suite or Playwright spawns its own.
- **OneDrive `.next` EINVAL**: a fresh `next dev` can die with
  `EINVAL: invalid argument, readlink '.next\package.json'`. Workaround used in this
  pass (documented in `AGENTS.md`): move `.next` aside
  (`%TEMP%\opencode\next-old2`) and let Next rebuild. Moving `.next` costs a full
  cold compile — first hit of a route can take 20–30 s in dev, which is why some
  timings below are slow.
- Test accounts are throwaway `@example.com` identities. Credentials and the TOTP
  secret are deliberately **not** written into this repo — see the audit session.
- The test account used for phases 4–5 has **MFA enabled**, so any sign-in for it
  must pass `/login/mfa` with a TOTP code.
