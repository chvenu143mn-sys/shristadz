# Upload product control — runtime result

Surface: `/upload` (`src/features/upload/UploadNext/`), the `up-card--dashed` "Link product" button and
the "Discard this post?" sheet it coexists with.
Probes: `probe5-{390,768,1440}.json`, `probe7-{390,768,1440}.json` (Playwright Chromium, disposable
`loginAsFreshUser` account promoted to `CREATOR` for the run, cleaned up afterwards).

## Verdict

**Reproduced**, and the cause is the same `ui-sheet-panel` regression as sign-out — not a
product-control bug.

The add-product button is not overlapped by the product sheet (open or closed). It *is* overlapped, at
mobile width, by the **closed "Discard this post?" sheet**, which is painted on page load and wins hit
testing over the button. That matches the report: a control sits over the add-product button and does not
go away.

## 1. Which button is which

There are two `button.up-card--dashed` elements on the page. The first in DOM order is **"Add cover"**
(y 451–501 at 390 and 768, 434–484 at 1440); the second is the real **"Link product"** card
(label text `Link product` + `Approved stores only.`, `src/features/upload/UploadNext/parts/
ProductsSection.tsx`). Measuring only `.first()` measures the cover card, so the two are reported
separately here.

## 2. "Add cover" is never overlapped

At all three viewports, before opening anything:

- no `position:fixed` / `position:sticky` element overlaps its box (`hits: []`)
- `document.elementFromPoint(centre)` returns a span inside the card itself (`hitsButton: true`)

Same after the product sheet was opened and closed (`afterCloseButton.overlap.hits: []`).

## 3. "Link product" is covered at 390×844

| viewport | card box (y) | closed sheet box (y) | geometric overlap | `elementFromPoint(centre)` |
| --- | --- | --- | --- | --- |
| 390×844 | 689–759 | 665–844 | **yes** | an `h2` **inside the dialog** (`hitIsDialog: true`) |
| 768×1024 | 689–759 | 838–1000 | no | a span inside the card (`hitIsCard: true`) |
| 1440×900 | 672–742 | 714–876 | yes | `<html>` — neither card nor dialog |

The closed sheet's text content is the discard prompt:
`"Discard this post?Your video, products and caption will be r…"`. At 390 its band starts at 665, above
the card at 689, so the card's centre point belongs to the sheet. This is the reported symptom.

The 1440 row is recorded as measured, not interpreted: the boxes overlap geometrically but the centre
point resolved to `<html>` rather than to the dialog, so this probe does **not** show the card being
blocked at desktop. The `<html>` result was later explained — it is the modal consent dialog forced to
`display:none` by `body:has(.fn-sheet, .ui-sheet-panel) .lg-consent`, which inerts the document
(`ui-sheet-regression.md`, "Related defect").

A second 1440 run (`probe8-1440.json`) placed the card at 638–708, above the closed panel's 714–876 band
with no geometric overlap, and still resolved the centre to `<html>` both before and after the sheet
fix was injected. The two runs differ by 34 px in the card's position; the overlap claim therefore rests
on probe5 only, and no measurement shows the closed sheet winning hit testing at 1440. Desktop blocking
was never demonstrated — the inert consent dialog, not the sheet, produced the `<html>` result.

## 4. The product sheet itself behaves correctly

Clicked the "Link product" card with a DOM `click()`:

- overlay appears as `div.up-sheetOverlay[role=dialog][aria-label="Link product"]`, covering the viewport
  from `top:0`, panel starting at 68 at 390
- while open, the only fixed element overlapping the "Add cover" card is that overlay
  (`overlap: 21083 px²` at 768, `21978 px²` at 1440 — expected, it is a modal)
- **Close button** (`aria-label="Close"`) closes it (`afterCloseButton`: overlay absent, `hits: []`)
- **Backdrop click** closes it (`afterBackdropClick`: overlay absent)
- **Escape** closes it (`afterEscape`: overlay absent)

So there is no leak where the product sheet stays on screen after being dismissed.

## 5. Back only opens the discard sheet when there is something to discard

Confirmed by source and by probe:

- Empty form: clicking `button[aria-label="Back"]` triggers `router.back()`; the page navigates, which is
  why probe5's Back step died with `Execution context was destroyed, most likely because of a navigation`.
  No sheet is opened.
- With a caption typed into `textarea.up-textarea`: Back sets `confirmDiscard(true)`, the dialog becomes
  `open:true, :modal:true`, and the URL stays `/upload`. Verified at 390, 768 and 1440
  (`probe7-*.json` → `afterBack`).

This satisfies "it must appear only after the user clicks Back" for the *modal* state — but not for the
*paint* state, because the dialog is mounted and painted the whole time (section 3).

## 6. Opened discard sheet anchors to the top

`afterBack` measures `top:0, bottom:179` (390) and `top:0, bottom:162` (768 and 1440) — the same
top-anchoring defect documented in `ui-sheet-regression.md`, not the intended bottom sheet.

## 7. The paint defect is fixed by the two `ui.css` declarations

`dialog.ui-sheet-panel:not([open]){display:none}` and `top:auto` in `.ui-sheet-panel` — injected first
(`probe8-390.json`, `probe8-768.json`, `probe9-*.json`), then written into `src/features/ui/ui.css` and
re-measured on the applied stylesheet (`probe14-upload-390.json`, `probe14-upload-768.json`):

| viewport | closed panel after fix | Back with a typed caption |
| --- | --- | --- |
| 390×844 | `display:none`, 0×0, card centre resolves to a span inside the card | `open:true, :modal:true, top:665, bottom:844`, URL stays `/upload` |
| 768×1024 | `display:none`, 0×0 | `open:true, :modal:true, top:838, bottom:1000 (vh−24), left:252, right:732` |

On the applied stylesheet at 390×844 the "Link product" card is clicked for real (no injection, no DOM
`click()`), and the product sheet opens. So while the form is idle the card is covered by nothing, and the
discard sheet appears — correctly anchored — only after Back. That is the requirement as reported.

## What is not changed

No upload component, route or control was edited — the `Link product` card and the Back/discard logic are
as shipped. The only `src/` change behind this flow is the shared sheet CSS above.
