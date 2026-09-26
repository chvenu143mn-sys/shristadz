# Playwright suites

Phase 27.

---

## `npm run test:visual` — **PASS, 10/10, zero snapshot updates**

Config: `visual/playwright.visual.config.ts`
(`webServer: npm run dev -- --port 3110`, `reuseExistingServer: !CI`, artefacts
redirected outside the app tree so Next's watcher does not rebuild mid-run).

Routes × viewports: `/login`, `/signup`, `/onboarding`, `/forgot-password`,
`/offline` × mobile + desktop = **10**.

| Run | Result | Notes |
|---|---|---|
| 1 (after fixes F1–F3) | **10 passed (46.2 s)** | run with no competing load |
| 2 (concurrent with a 20-route inventory) | **2 failed, 8 passed** | see below |
| 3 (after the `AppBoot` fix, F6) | **10 passed (1.4 m)** | |
| 4 (after F7 billing, F8 vitest, docs sync) | **10 passed (29.8 s)** | zero snapshot updates |
| 5 (after F9: dead `.snap-*` CSS removed from both apps, `/become-creator` allowlist) | **10 passed (56.1 s)** | zero snapshot updates |
| 6 (after 9g: `?intent=creator` survives the login hop) | **10 passed (29.5 s)** | zero snapshot updates |

### Run 2 — the two failures were not layout diffs

```
[mobile] › visual: /forgot-password   27446 px different (ratio 0.09)
[mobile] › visual: /offline           23240 px different (ratio 0.08)
```

Inspecting the *actual* PNGs showed the **AppBoot full-screen recovery overlay**
(*We couldn't load your account*) plus the dev reticle `1 Issue` badge — not a
typography or spacing change. The config **reuses the dev server on :3110**, and a
20-route authenticated sweep was hitting that same server at the same time; cold
route compilation pushed `/api/flow/state` past `AppBoot`'s 6 s abort.

**Baselines were never updated.** `git status` shows no file under
`visual/*.spec.ts-snapshots/` modified or untracked.

---

## `npm run test:e2e` — **PASS, 99/99 (8.3 m)**

Config: `playwright.config.ts` — `baseURL: http://localhost:3000`,
`webServer: npm run dev`, `reuseExistingServer: true`, 1 worker, 30 s/test.

### Startup problem (environmental)

First attempt died before running anything:

```
[WebServer] [Error: EINVAL: invalid argument, readlink '…\SHRISTY\.next\package.json']
Error: Process from config.webServer exited early.
```

This is the documented OneDrive `.next` problem. The visual suite never hit it
because it reused the already-running server on `:3110`. Resolution used here:

1. move `.next` aside → `%TEMP%\opencode\next-old2` (356 MB),
2. start `npm run dev` on `:3000` and wait for `PORT_3000_LISTENING`,
3. run `npm run test:e2e` — Playwright then reuses it instead of spawning one.

**Re-resolved 2026-09-26 (F9 pass) more durably.** Moving `.next` aside is not
permanent — OneDrive re-placeholder-izes it. Counted **132 of 577** files under
`.next` carrying the `ReparsePoint` attribute (`package.json`, `prerender-manifest.json`,
`routes-manifest.json`, all of `cache/webpack/*`), which is why `readlink` fails.
Fix used this time: build + serve from the temp copy, which has **0** reparse points —

1. `build.ps1` → copy to `%TEMP%\opencode\buildcheck\SHRISTY2` + `npm run build`
   (`BUILD EXIT=0`, all manifests present),
2. clear the temp `.next`, start `npm run dev` there on `:3000` (verified:
   PID serving `SHRISTY2\node_modules\next\dist\server\lib\start-server.js`),
3. `npm run test:e2e` from the repo — Playwright reuses `:3000`.

Also cleared a leftover `nul` reserved-name artifact in the temp copy with the
`\\?\` prefix (`[System.IO.File::Delete]`) — `Remove-Item` cannot delete it.

### Partial run (15 min, cut off by the 900 s command timeout)

```
44 of 98 completed — 43 ok, 1 x
x  audit: /profile @ mobile (30.5s)
```

`/profile @ tablet` and `/profile @ desktop` passed in the same run, so the mobile
failure is consistent with a **cold-compile first hit** exceeding the 30 s test
timeout rather than a rendering defect. Every other audit screenshot at all three
viewports passed (see `RESPONSIVE.md`).

`audit-guards.spec.ts` passed: admin earnings API gone, affiliate tracking route
gone, creator API carries no earnings field, push subscribe rejects unauthenticated.

### Full run

```
99 passed (8.3m)
```

Zero failures, zero flaky, zero skipped. The `[WebServer] ⨯ Error: Unauthorized`
lines in the log are **expected**: several specs deliberately probe protected routes
while signed out to assert they are refused. The
`webpack.cache.PackFileCacheStrategy … ENOENT … rename '.next\cache\…gz_'` warning is
the known OneDrive `.next` sync issue, not an application error.

Final tally is also summarised in `FINAL_REGRESSION.md`.

### Re-run after 9g (2026-09-26)

The three files the 9g fix touches (`src/middleware.ts`, `src/lib/flow/state.ts`,
`src/lib/flow/state.test.ts`) were synced into the temp copy first, so this run
exercised the **new** middleware rather than the pre-fix build:

```
99 passed (8.6m)
```

Confirmed directly against that same server immediately before the run:

```
GET /settings/billing?intent=creator  -> 307 /login?redirect=%2Fsettings%2Fbilling%3Fintent%3Dcreator
GET /settings/billing?next=<host>     -> 307 /login?redirect=%2Fsettings%2Fbilling   (stripped)
```

`onboarding-hashtags-oauth.spec.ts:107` — `creator intent -> plan selection` — is
the spec that asserts the journey ends at `/settings/billing?intent=creator`; it
passed in this run.

---

## Suites in the repo

| Command | Scope |
|---|---|
| `npm run test` | vitest unit/component |
| `npm run test:e2e` | `tests/e2e/` — 11 specs, 99 tests |
| `npm run test:e2e:creator` | creator onboarding only |
| `npm run test:visual` | screenshot diff over static routes |

e2e specs: `audit-guards`, `audit-screenshots`, `auth`, `creator-onboarding`,
`creator-subscription`, `feed`, `flow-baseline`, `guards`, `legal`,
`onboarding-hashtags-oauth`, `video`.
