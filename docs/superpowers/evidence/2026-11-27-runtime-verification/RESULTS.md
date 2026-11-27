# Runtime verification results — 2026-11-27

Environment: repository working tree `C:\Users\venug\OneDrive\Desktop\SHRISTY`, main app `http://localhost:3000`, admin app `http://localhost:3001`, Node `v24.22.3`, Playwright Chromium (`@playwright/test` 1.65.0), git HEAD `abb1d5cf` (plus local `3c6c2881`, `6b8c22da`). No browser profile with a production or admin session was available; all browser observations used the repo's disposable `loginAsFreshUser` account, cleaned up after each test.

## Prerequisites (P1–P5)

| Check | Result |
| --- | --- |
| P1 `.next` outside OneDrive | **pass** — root and admin `.next` are junctions to `C:\Users\venug\AppData\Local\getnayi\next-cache\{root,admin}\build` |
| P2 main dev server | **pass** — `/api/version` 200; unauthenticated `/settings` and `/upload` answer 307 to `/login` |
| P3 admin dev server | **not exercised** — no admin session, so no admin route was called |
| P4 test identities | **not available** — no Admin A / Admin B / Creator C; the disposable viewer account was the only identity used |
| P5 `ADMIN_SUPER_USER_IDS` | **unset** — absent from both `apps/admin/.env.local` and the root `.env.local`, so `adminSuperUsers()` returns an empty set locally |

## Decision table

| Flow | Reported symptom | Reproduced? | Decisive evidence | Action |
| --- | --- | --- | --- | --- |
| Moderation | Moderation action fails / is denied | **not executed** | No admin session exists (gate cookie + password + TOTP) and creating an `isAdmin` user would be a real privilege grant. Source: `/api/moderation` calls only `moderationPermissionDenied` (`route.ts:252`), which denies an admin target unless the actor is in `ADMIN_SUPER_USER_IDS`; that list is empty locally. | no change — re-open with the acting admin account and the target video's `isAdmin`/`role` |
| Sign-out | Confirmation sheet does not appear / behaves wrongly | **yes** | Closed dialog is painted and hit-testable on `/settings` at all three viewports (`open:false, display:flex, pointer-events:auto`, band 687–844 / 842–1000 / 718–876) and Playwright logged `<dialog …> intercepts pointer events` while clicking the Sign out row at 1440×900. When opened it anchors to `top:0` (`bottom:157/158`). Cancel and Confirm themselves are correct (`POST /settings` → 303, `sb-*` cleared, lands on `/login`). | **fixed** (shared `ui.css` regression) |
| Password recovery | Reset link fails / goes to the feed / says expired | **not executed** for the valid link; **yes** for the invalid branches | No deliverable inbox: only `@getnayi.test` accounts are creatable and GoTrue rejects reserved `.test` domains. Live: `GET /auth/callback/recovery` → `307 /forgot-password?error=missing_code`; `?code=zzzz-invalid-probe-code` → `307 /forgot-password?error=expired`; all three error pages 200 with distinct copy and a live retry form. | no change — valid-link branch needs one real inbox |
| Upload product control | A control persistently covers the add-product button | **yes** | At 390×844 the `Link product` card (y 689–759) is overlapped by the closed "Discard this post?" panel (y 665–844) and `document.elementFromPoint` at the card's centre returns an `h2` **inside that dialog**. At 768×1024 there is no overlap and the card is hittable. Back with a typed caption opens the discard sheet (`:modal:true`, `top:0`); Back on an empty form navigates instead. | **fixed** (shared `ui.css` regression) |

Two rows share one root cause: `src/features/ui/ui.css:159` sets `display:flex` on `.ui-sheet-panel` with no `[open]` guard, and no `dialog:not([open])` rule exists anywhere under `src/**/*.css`, so every always-mounted `Sheet` paints while closed. `c1204831` (2026-11-26) introduced it by moving sheets to a native `<dialog>`. Full analysis: `ui-sheet-regression.md`.

The repair was verified by injecting two declarations, then applied to `src/features/ui/ui.css` and
re-verified on the real stylesheet:

```css
.ui-sheet-panel{ … top:auto … }
dialog.ui-sheet-panel:not([open]){display:none}
```

Closed panels become `display:none` 0×0 boxes at 390, 768 and 1440, and opened panels land on their
documented anchor (390: `665–844`; 768: `838–1000`, `left 252–732`; 1440 `/settings`: `718–876`,
`588–1068` = centered 480px card with `bottom:24px`). Measurements in `probe8-*.json` and
`probe9-*.json` (injected) and `probe14-*.json` (applied); details in `ui-sheet-regression.md`.

Gates after the change: `verify:css` 27 stylesheets clean, `verify:tokens` clean, `verify:illustrations`
1186 files clean, `npm run typecheck` clean, and `npm run test:visual` = 20 passed / 12 skipped /
0 failed with **zero** baseline updates.

## New defect found while verifying

While probing hit testing, a second defect surfaced that explains every `<html>` result recorded across
probes 7, 9, 10, 11 and 12:

`src/features/native/native.css:339` hides the consent dialog whenever a sheet element exists in the
DOM — `body:has(.fn-sheet, .ui-sheet-panel) .lg-consent { display: none; }` — but `Sheet` has been
always-mounted since `c1204831`, so the condition is permanently true on `/settings` and `/upload`.
`PreferencesDialog` calls `showModal()`, so the dialog is `open:true, :modal:true` and 0×0 at
`display:none`: invisible, unpainted, and still making the entire document inert. A fresh
undecided-consent visitor gets a page that looks normal and accepts no input.

`probe13-390.json` isolates it: deleting exactly that rule through the CSSOM flips the dialog to
`display:flex, rect [12,196,366,560]` and `elementFromPoint` starts returning
`dialog.lg-consent.lg-dialog`; `body.matches(':has(.fn-sheet, .ui-sheet-panel)')` stays `true`
throughout. **Fixed** in the same commit — the rule is now scoped to
`body:has(.fn-sheet[open], .ui-sheet-panel[open])`, and `probe14-*` shows the dialog painted
(`display:flex`, 768: `[272,444,480,560]`, 1440: `[896,316,520,560]`) with "Only necessary" accepting a
real pointer click. Full write-up: `ui-sheet-regression.md` ("Related defect").

## Deliberately not tested

These are production-only or privilege-granting paths and were refused, as the runbook requires:

- enabling maintenance mode, or writing any `AppSetting` row
- deleting an account, purging a user's data, or reversing a soft delete
- sending a notification campaign, approving or cancelling one
- changing a user's plan or granting Elite
- creating an `isAdmin` / `ADMIN` user to obtain a moderation session
- performing a moderation action on any real user's video

The Stage 1 plans cover the confirmed defects with their own tests, and these production paths remain covered by those tests rather than by live execution.

## Follow-up instruction for each unverified row

- **Moderation** — no implementation change; the reported symptom was not reproducible in this environment; re-open only with the user's exact device/browser/step sequence, plus the acting admin account and whether the target video's owner has `isAdmin = true` or `role = "ADMIN"`. That single fact selects between "expected control" and "real defect".
- **Password recovery (valid link)** — no implementation change; the reported symptom was not reproducible in this environment; re-open only with the user's exact device/browser/step sequence, plus one deliverable address the user controls so `/auth/callback/recovery` can be followed with a live code.

## Discrepancies and corrections

1. **Plan predicted `302`, the route answers `307`.** `NextResponse.redirect` defaults to 307. Targets are identical; a browser follows both. Documentation error in the plan, not a behaviour defect.
2. **The sign-out plan's `/api/me` probe is not a session indicator.** `src/app/api/me/route.ts` returns **200 `null`** to a guest, never 401, so the plan's expected `401` after sign-out cannot occur. Session state was read from the `sb-*` cookie jar and the final path instead.
3. **The upload plan's Step 1 snippet measures the wrong element.** `document.querySelector('button.up-card--dashed')` returns the **"Add cover"** card (first in DOM order), not the add-product card. Both are measured separately in `upload-control.md`; only the product card is affected.
4. **probe6's `rowBlock` measurement is invalid** (row read at y 1011–1067, below the 844px fold). The pointer-blocking claim rests on Playwright's actionability log, which is quoted in `signout.md`.
5. **Pointer reachability inside an open sheet is not established.** Playwright resolves the modal's confirm button as visible/enabled/stable but cannot pointer-click it (`<html …> intercepts pointer events`). Two distinct contributors were identified afterwards: the closed panel painting over the page, and the modal consent dialog in its `display:none`-but-`open` inert state. Clipping vs. the 260 ms `ui-sheet-slide-up` animation is still not separated, so handlers were exercised with a DOM `click()`; their semantics are verified, their pointer reachability is not.
6. **Every `<html>` hit-testing result in probes 7, 9, 10, 11 and 12 was the inert consent dialog, not the sheet.** `body:has(.fn-sheet, .ui-sheet-panel) .lg-consent{display:none}` applies to a `showModal()` dialog whenever any sheet element is mounted, which is always. Confirmed by removing that single rule via the CSSOM (`probe13-390.json`). Earlier readings that treated those results as sheet-related are superseded.
7. **The 1440 desktop overlap in `probe5` did not reproduce in `probe8`.** probe5 placed the card at 672–742 against the sheet's 714–876 (overlap); probe8 placed the same card at 638–708 (no overlap), a 34 px difference. Neither run resolved the card's centre to the card, and neither showed the sheet winning a pointer. The 390×844 overlap is the only demonstrated pointer-block; desktop blocking is unproven.

## Tree state

`src/` changes from this session: `src/features/ui/ui.css` (3 lines: `top:auto`, the
`dialog.ui-sheet-panel:not([open])` guard) and `src/features/native/native.css` (1 line: the `[open]`
scoping of the consent rule). No component, route or API code was modified. Everything else written is
under `docs/superpowers/{specs,plans,evidence}/`.

Every throwaway probe (`tests/e2e/zz-probe*.spec.ts`, matching `test-results/zz-probe*`) was deleted
after the run; the `probe*.json` files and six screenshots are the retained artefacts. The user's
pre-existing working-tree changes were never staged or reverted.
