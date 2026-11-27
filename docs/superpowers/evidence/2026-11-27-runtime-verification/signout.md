# Sign-out flow — runtime result

Surface: `/settings`, Sign out row (`button.st-row`) and its confirm sheet (`src/lib/ui/Sheet.tsx`).
Probes: `probe6-390.json`, `probe6-768.json`, `probe6-1440.json` (Playwright Chromium, disposable
`loginAsFreshUser` account, each test cleaned up afterwards).

## Verdict

**Reproduced.** The sign-out *sheet* is defective; the sign-out *action* is correct.

- The confirm dialog is painted on page load, while closed.
- When opened it anchors to the top of the viewport instead of the bottom.
- Cancel and Sign out both do exactly the right thing.

The sheet defect is not sign-out-specific — it is the `ui-sheet-panel` regression documented in
`ui-sheet-regression.md`, and it affects every `Sheet` caller.

## 1. Closed sheet is painted and hit-testable

Measured immediately after `/settings` loaded, before any interaction:

| viewport | `open` | `:modal` | `display` | painted band (y) | `pointer-events` | `z-index` |
| --- | --- | --- | --- | --- | --- | --- |
| 390×844 | `false` | `false` | `flex` | 687–844 (h 157) | `auto` | 50 |
| 768×1024 | `false` | `false` | `flex` | 842–1000 (h 158) | `auto` | 50 |
| 1440×900 | `false` | `false` | `flex` | 718–876 (h 158) | `auto` | 50 |

Its text content was readable in the closed state at all three viewports:
`"Sign out?You'll need to sign back in to use Getnayi.CancelSign out"`.

Cause: `src/features/ui/ui.css:159` sets `display:flex` on `.ui-sheet-panel` with no `[open]` guard, and
no `dialog:not([open])` rule exists anywhere under `src/**/*.css`. An author-origin `display` beats the
UA-origin `dialog:not([open]){display:none}`, so a closed panel lays out and paints like any other fixed
box. Full analysis in `ui-sheet-regression.md`.

## 2. Pointer-blocking is real on desktop, viewport-dependent

Observed while trying to click the Sign out row with a real pointer at 1440×900:

```
<dialog aria-label="Sheet" class="ui-sheet-panel">…</dialog> intercepts pointer events
```

Retried by Playwright until timeout. The same row was clickable at 390×844, where it sits above the
closed panel's band.

Caveat recorded for accuracy: probe6's own `rowBlock` measurement is **not** valid evidence. It read the
row at `y=1011–1067` (below the 844px fold, `hit:null`) because the page was not scrolled to it, so it
cannot show the overlap. The blocking claim rests on Playwright's actionability log above, which is the
decisive artefact.

## 3. Opened sheet anchors to the top, not the bottom

After a DOM `click()` on the Sign out row, the dialog became `open:true, :modal:true` and measured:

| viewport | top | bottom | left–right |
| --- | --- | --- | --- |
| 390×844 | 0 | 157 | 0–390 |
| 768×1024 | 0 | 158 | 252–732 |
| 1440×900 | 0 | 158 | 588–1068 |

`anchoredTo: "top"` at all three. The intended presentation is a bottom sheet on mobile and a
bottom-anchored card (`left:232px; right:16px; bottom:24px`) above 768px. Cause: the UA applies
`inset:0` + `margin:auto` to a modal dialog; `ui.css:159` overrides `left/right/bottom` and forces
`margin:0` but never sets `top`, so the box is over-constrained, `bottom` is discarded, and the panel
sits at `top:0`.

## 4. Cancel is correct

Clicked Cancel at all three viewports:

- dialog returns to `open:false, :modal:false`
- `sb-zsxlcjgickerzatlzqnj-auth-token` still present in the cookie jar
- URL stays `http://localhost:3000/settings`

## 5. Sign out is correct

Clicked the destructive `Sign out` button inside the modal:

| viewport | POST observed | final path | `sb-*` cookies after |
| --- | --- | --- | --- |
| 390×844 | `POST /settings` → **303** | `/login` | none |
| 768×1024 | `POST /settings` → **303** | `/login` | none |
| 1440×900 | `POST /settings` → **303** | `/login` | none |

Cookies are cleared within ~800–1600 ms of the POST, before the client-side navigation to `/login`
completes. No error path taken.

## 6. Method caveat — `/api/me` is not a session probe

`src/app/api/me/route.ts` returns **200 `null`** for a guest rather than 401. Every `me:200` sample in
`probe6-*.json` (including the ones after sign-out) is therefore uninformative; session state was
determined from the `sb-*` cookie jar and the final path instead.

A second caveat: handlers were driven with a DOM `click()`, not a pointer click, because Playwright
cannot pointer-click inside the sheet here (`<html …> intercepts pointer events` on the modal's own
confirm button). Two separate causes were since identified for that message: the closed panel painting
over the page, and — after ~2 s — the modal consent dialog being forced to `display:none` by
`body:has(.fn-sheet, .ui-sheet-panel) .lg-consent`, which inerts the whole document
(`ui-sheet-regression.md`, "Related defect"). Neither separates clipping from animation timing for a
pointer click, so the handler semantics above are verified while pointer *reachability* of the modal's
buttons is not.

## 7. The presentation defect is fixed by the two `ui.css` declarations

`dialog.ui-sheet-panel:not([open]){display:none}` and `top:auto` in `.ui-sheet-panel` — first injected and
re-measured (`probe8-1440-settings.json`), then committed to `src/features/ui/ui.css` and re-measured on
the applied stylesheet (`probe14-settings-1440.json`):

- closed panel: `display:none`, 0×0 (was `flex`, y 718–876)
- opened panel: `top:718, bottom:876, left:588, right:1068` — centered 480px card with `bottom:24px`,
  i.e. the documented desktop presentation, rather than `top:0`
- a real pointer click on the Sign out row opens the sheet and the URL stays `/settings`

## What is not changed

The sign-out action itself is untouched: `POST /settings` → 303 → `/login` with `sb-*` cleared is the
existing, correct behaviour. The only `src/` change behind this flow is the shared sheet CSS above; no
sign-out component or route was edited.
