# `ui-sheet-panel` regression — root cause

Scope: `src/features/ui/ui.css`, `src/lib/ui/Sheet.tsx`. Reproduced on `/settings` and `/upload`.
Introduced by `c1204831` "refactor: feed sheets to native dialog top layer" (2026-11-26).

## What changed

Before `c1204831` the sheet was a Radix dialog: the panel markup existed in the DOM only while
`open` was true, so a closed sheet painted nothing.

`c1204831` replaced it with a native element that is **always mounted**:

- `src/lib/ui/Sheet.tsx` renders `<dialog className="ui-sheet-panel">` unconditionally and drives it
  from an effect — `open && !node.open → node.showModal()`, `!open && node.open → node.close()`.
- `src/features/ui/ui.css:159` gives the panel `position:fixed;left:0;right:0;bottom:0;…display:flex…`.
  There is **no** `[open]` guard on that rule and no `dialog:not([open])` rule anywhere under
  `src/**/*.css`.

## Why a closed `<dialog>` still paints

The UA stylesheet hides a closed dialog with `dialog:not([open]){display:none}`. That is a **UA-origin**
declaration, so it loses to any author declaration regardless of specificity. `ui.css:159` sets
`display:flex` from the author origin on the same element, so the closed panel is laid out and painted
like any other fixed box. `d.open === false` only means the element is not in the top layer — it says
nothing about whether it renders.

Measured (probe3, all three viewports): closed panel is `open:false, modal:false, display:flex,
visibility:visible`, occupying the bottom band of the viewport (`y=687–844` at 390×844, `y=842–1000`
at 768×1024, `y=718–876` at 1440×900).

## Consequence 1 — the closed panel hit-tests

A painted fixed box with the default `pointer-events:auto` participates in hit testing even when it is
not in the top layer. Playwright's actionability check reports this directly:

```
<dialog aria-label="Sheet" class="ui-sheet-panel">…</dialog> intercepts pointer events
```

observed while clicking `button.st-row` ("Sign out") on `/settings` at 1440×900. The Settings page's
last row falls inside the closed panel's band, so on desktop the row cannot be clicked with a real
pointer. At 390×844 the same row was reachable, so the impact is viewport-dependent, not universal.

## Consequence 2 — the modal panel anchors to the top

`showModal()` puts the element in the top layer, where the UA applies modal-dialog positioning:
`inset:0` with `margin:auto`, which is what centres a dialog. `ui.css:159` overrides `left/right/bottom`
to `0` and forces `margin:0`, and `:163` adds `bottom:24px` from 768px up — but neither rule sets
`top`. With `top` pinned by the UA and `margin:auto` replaced by `margin:0`, the box is
over-constrained; `bottom` is discarded and the panel sits at `top:0`.

Measured after `showModal()`: `top:0, bottom:157, h:157` at 390×844; `top:0, bottom:158, h:158,
left:252` at 768×1024. `anchoredTo: "top"` in both cases. The intended presentation — a bottom sheet
on mobile, a bottom-anchored card at `left:232px;right:16px;bottom:24px` on tablet/desktop — is not
what renders.

## Not established

- Whether the top-anchored box clips its own buttons. At 390×844 Playwright could not hit the modal's
  "Sign out" confirm button (`<html …> intercepts pointer events`) while the button resolved, was
  visible/enabled/stable. That is consistent with clipping, with the 260ms `ui-sheet-slide-up`
  animation, or with a top-layer hit-test quirk; the probe does not separate them. Click-handler
  semantics were therefore exercised with a DOM `click()` instead of a pointer click, and the probe
  reports the two separately.
- Whether any surface other than `/settings` and `/upload` is affected. `Sheet` is shared, so every
  caller of the component inherits both consequences.

## Fix (applied and verified at runtime)

Two declarations, both inside `ui.css`, and no component change:

1. Guard the paint: `dialog.ui-sheet-panel:not([open]){display:none}`
2. Re-anchor the modal: `top:auto` in `.ui-sheet-panel`

They were first injected at runtime with `page.addStyleTag()` and re-measured (`probe8-*.json`,
`probe9-*.json`), then written into `src/features/ui/ui.css` and re-measured on the applied stylesheet
(`probe14-*.json`).

Closed panel becomes an unhittable 0×0 box at every viewport:

| viewport | before (closed) | after fix (closed) |
| --- | --- | --- |
| 390×844 `/upload` | `display:flex`, y 665–844 (h 179) | `display:none`, 0×0 |
| 768×1024 `/upload` | `display:flex`, y 732–802 band start | `display:none`, 0×0 |
| 1440×900 `/upload` | `display:flex`, y 714–876 | `display:none`, 0×0 |
| 1440×900 `/settings` | `display:flex`, y 718–876 | `display:none`, 0×0 |

With the panel at `display:none` the "Link product" card at 390×844 resolves its own centre point
(`hit: "span."`, `hitIsCard: true`) instead of returning an `h2` inside the dialog.

Opened panel lands where the CSS intends:

| viewport | route | top | bottom | left–right |
| --- | --- | --- | --- | --- |
| 390×844 | `/upload` (Back with typed caption) | 665 | 844 (h 179) | 0–390 |
| 768×1024 | `/upload` (Back with typed caption) | 838 | 1000 (`vh−24`) | 252–732 |
| 1440×900 | `/settings` (Sign out row opened) | 718 | 876 | 588–1068 |

The 1440 `/settings` box is exactly the documented desktop target: centered `max-width:480px`
(`588–1068`) with `bottom:24px` (`876 = 900−24`). The modal state is unchanged by the fix
(`open:true, :modal:true`), so the discard sheet appears only after Back and the sign-out sheet only
after the row is activated — the paint half of the requirement is what the fix repairs.

### Re-measured on the applied stylesheet

`probe14-upload-390.json`, `probe14-upload-768.json`, `probe14-settings-1440.json` — three Playwright
runs against the edited `ui.css`, no style injection, disposable account cleaned up after each.

| viewport | route | closed panel | opened panel |
| --- | --- | --- | --- |
| 390×844 | `/upload` | `display:none`, rect 0,0,0,0 | card hit-stack is `span.` → the card; a real pointer click opens the sheet |
| 768×1024 | `/upload` | `display:none`, rect 0,0,0,0 | reached by pointer click |
| 1440×900 | `/settings` | `display:none`, rect 0,0,0,0 | `[588,718,1068,876]`, `top:718`, `bottom:876`, URL stays `/settings` |

`verify:css` (27 stylesheets), `verify:tokens` (23 stylesheets / 342 TSX / 368 z-index files) and
`verify:illustrations` (1186 files) all report clean afterwards.

Either change can affect rendering, so it needs `npm run verify:css` plus `npm run test:visual`, and the
visual baselines must not be updated unless the redesign is intended.

## Related defect found while verifying: a modal consent dialog can hide itself and inert the page

Same commit, different rule, independent of the `ui.css` fix.

`src/features/legal/PreferencesDialog.tsx:283` renders `dialog.lg-consent.lg-dialog` and calls
`node.showModal()` once the consent state is undecided. `src/features/native/native.css:339` then applies:

```css
body:has(.fn-sheet, .ui-sheet-panel) .lg-consent { display: none; }
```

That rule was written when a sheet's markup existed only while open. Since `c1204831` the `Sheet`
component is always mounted, so `body:has(.ui-sheet-panel)` is true on every page that renders a Sheet —
whether or not it is open. The consent dialog therefore becomes `open:true, :modal:true, display:none`:
in the top layer, invisible, 0×0, and still making the rest of the document inert.

Measured at 390×844 on `/upload` (`probe12-390.json`, `probe13-390.json`):

- before 2 s the page hit-tests normally (`elementFromPoint` at mid-page returns `h2.up-section-label`)
- from ~2 s: `atCardCentre: ["html.dark …"]`, every point resolves to `<html>`, no `[inert]` attribute is
  present anywhere, the card is `checkVisibility() === true` with `pointer-events:auto`
- the dialog list is `[{ui-sheet-panel, display:flex}]` plus `[{lg-consent lg-dialog, open:true,
  :modal:true, display:none, rect 0,0,0,0}]`

Removing just that rule through the CSSOM (`deleteRule`) flips the same dialog to
`display:flex, rect [12,196,366,560]` and `elementFromPoint` immediately returns
`dialog.lg-consent.lg-dialog`. `document.body.matches(':has(.fn-sheet, .ui-sheet-panel)')` stays `true`
throughout, so the change in hit testing is attributable to the rule and nothing else.

This explains the `<html>` hit results recorded in probe7, probe9, probe10, probe11 and probe12 at 1440,
768 and 390: they were the inert document, not the sheet and not the injected fix. It also means a real
undecided-consent visitor on `/settings` or `/upload` gets a page that looks normal and accepts no input
at all.

**Fixed** in the same commit: `src/features/native/native.css:339` now reads
`body:has(.fn-sheet[open], .ui-sheet-panel[open]) .lg-consent { display: none; }`, so the rule fires
only while a sheet is genuinely open. Re-measured on the applied stylesheet (`probe14-*`): the consent
dialog is `display:flex` at 768 (`[272,444,480,560]`) and 1440 (`[896,316,520,560]`), and a real pointer
click on "Only necessary" succeeds (`consentClick.ok: true`) — previously impossible, because the whole
document was inert.
