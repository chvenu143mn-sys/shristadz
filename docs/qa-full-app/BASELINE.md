# Baseline — the completion gate

Every command below was run to completion in this pass. No snapshot or baseline file
was updated at any point (`test:visual:update` was **never** invoked).

## Results

| Command | Result |
|---|---|
| `npm run typecheck` | **PASS** — `tsc --noEmit`, 0 errors |
| `npm run lint` | **PASS** — 0 errors, 21 pre-existing warnings (all `@next/next/no-img-element`, `prefer-const`, unused eslint-disable; none introduced here) |
| `npm run verify:css` | **PASS** — 24 stylesheets clean (strict brace/paren scan) |
| `npm run verify:illustrations` | **PASS** — 726 files checked, no custom illustrations / raster art / local `background-image` |
| `npm run verify:tokens` | **PASS** — `tokens.css` fresh, 21 stylesheets token-clean |
| `npm test` | **PASS — 48 files / 278 tests** (after the `vitest.config.ts` JSX fix, F8) |
| `npm run test:visual` | **PASS — 10/10**, 0 snapshots updated (latest run: 29.8 s) |
| `npm run test:e2e` | **PASS — 99/99**, 8.3 m, 0 failed / 0 flaky |
| `npm run build` | **PASS — exit 0**, 24.0 s compile, 59 static pages, 0 lint errors |

## Gate runs in this pass

### Run 1 — static gate after fixes F1–F3

All five static commands green. (See `FIXES.md` for what was changed.)

### Run 2 — `test:visual`, **FAIL (2/10)**

```
[mobile] › visual: /forgot-password   27446 px different (ratio 0.09)
[mobile] › visual: /offline           23240 px different (ratio 0.08)
8 passed
```

**Not a layout regression.** The "actual" PNGs showed the *full-screen AppBoot
recovery overlay* (`We couldn't load your account / We couldn't reach Getnayi…`)
with the dev reticle `1 Issue` badge, instead of the page.

Root cause: `visual/playwright.visual.config.ts` sets
`webServer: { command: "npm run dev -- --port 3110", reuseExistingServer: !CI }`,
so the suite **reuses the already-running dev server**. A 20-route authenticated
status sweep was running against that same server at the same time, first-hit route
compilation pushed `/api/flow/state` past `AppBoot`'s 6 s request timeout, and
`AppBoot` painted its error state into the screenshots.

### Run 3 — `test:visual`, **PASS 10/10** with no competing load

```
10 passed (46.2s)
```

Zero updated snapshots.

### Run 4 — static gate after the `AppBoot` + search-href fixes

All five static commands green again.

### Run 5 — `test:visual` after the `AppBoot` fix

```
10 passed (1.4m)
```

Zero updated snapshots.

### Run 6 — the unit suite turned back on (F8)

`npm test` had been failing **91 tests across 25 files** with
`ReferenceError: React is not defined` — the tracked `vitest.config.ts` had no
`esbuild.jsx` override while `tsconfig.json:18` sets `"jsx": "preserve"`, so esbuild
compiled every `.tsx` test with the classic runtime. Adding
`esbuild: { jsx: 'automatic' }` plus an inert `vi.mock("@/lib/supabase/admin")` in the
webhook route test:

```
48 files / 278 tests passed
```

### Run 7 — final full gate

```
typecheck ✓   lint 0 errors / 21 warnings ✓   verify:css ✓
verify:illustrations ✓   verify:tokens ✓
npm test 278/278 ✓   test:visual 10 passed / 0 updated ✓
test:e2e 99 passed (8.3m) ✓   npm run build exit 0 ✓
```

`npm run build` ran in `%TEMP%\opencode\buildcheck\SHRISTY2` (OneDrive `.next`
`EINVAL` workaround). Its own lint pass reported the **same 21 warnings, 0 errors**,
so the gate and the real build agree.

### Run 8 — the F9 hygiene pass (this document)

```
typecheck ✓   lint 0 errors / 21 warnings ✓   verify:css ✓
verify:illustrations ✓   verify:tokens ✓   admin typecheck ✓   admin lint ✓
npm test 282/282 ✓   test:visual 10 passed / 0 updated ✓
test:e2e 99 passed (7.8m) ✓   npm run build exit 0 (temp copy) ✓
```

`npm test` went 278 → **282** with the two new guard suites
(`src/lib/db/migrations.test.ts`, `src/lib/flow/state.test.ts`). Every other number
is unchanged from Run 7, and `test:visual` again reported **0 updated** snapshots —
the dead `.snap-*` removal and the `/become-creator` allowlist entry changed no
rendered output.


### Run 9 — closing 9g (the `?intent=creator` query)

```
typecheck ✓   lint 0 errors / 21 warnings ✓   verify:css ✓
verify:illustrations ✓   verify:tokens ✓
npm test 290/290 ✓   test:visual 10 passed / 0 updated ✓
test:e2e 99 passed (8.6m) ✓   npm run build exit 0 (temp copy SHRISTY3) ✓
```

The unit count moved 282 -> **290** with the eight new `?intent=creator` guard
tests in `src/lib/flow/state.test.ts`. `test:visual` again reported **0 updated**
snapshots: the fix is pure redirect logic, so nothing rendered differently. The
e2e run went against the temp copy *after* the three changed files were synced
into it, i.e. the 99 passing tests exercised the new middleware, not the old one.

## Proof that baselines were never touched

`git status --porcelain` after all runs shows only source edits —
**no `visual/*.spec.ts-snapshots/*.png` file is modified or untracked**:

```
 M .env.example                       M src/app/api/billing/checkout/route.ts
 M .gitignore                         M src/app/api/webhooks/razorpay/route.ts
 M AGENTS.md                          M src/app/api/webhooks/razorpay/route.test.ts
 M vitest.config.ts                   M src/lib/razorpay.ts
 M src/middleware.ts                  M src/lib/subscriptions.ts
 M src/lib/plan-presentation.ts       M src/app/(main)/settings/billing/BillingClient.tsx
 M src/components/flow/AppBoot.tsx    M src/features/search/SearchNext.tsx
 M src/app/(auth)/… (5 files)         M src/app/api/billing/{cancel,plan-change}/route.ts
 M tests/e2e/* (8 files)              M docs/billing/* docs/security/* docs/architecture/*
 M src/app/(main)/become-creator/BecomeCreatorClient.tsx
?? docs/qa-full-app/
```

What matters is what is **absent**:

- no `visual/*.spec.ts-snapshots/*.png` — modified or untracked,
- no `.env.local`, `.env.vercel` or any `.env*` (`.gitignore:59 .env*`),
- no `test-results/`, no Playwright/auth state, no capture artifacts
  (a stray blank `qa/checkout-razorpay.png` from a failed capture was deleted),
- `docs/qa-full-app/` is the new audit documentation (untracked until commit).

The Run 8 `git status` is the same story: source and docs edits only, still **no
`visual/*.spec.ts-snapshots/*.png` file modified or untracked**.


