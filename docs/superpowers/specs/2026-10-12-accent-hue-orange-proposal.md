# Accent hue: adopt `#FF6A00` (proposal — NOT applied)

**Status:** proposal only. Nothing in the app has been changed. No commit made.
**Date:** 2026-10-12

## Why this document exists

The repo currently bans `#FF6A00`. The stated reason (`DESIGN.md` principle 4)
is *"Legacy orange `#FF6A00` (2.87:1, AA fail) is banned."*

That reason is **only half true**, and measuring it changes the decision.

## Measured contrast

Computed with the WCAG 2.x relative-luminance formula against the real surfaces.

| Case | Ratio | Verdict |
|---|---|---|
| `#FF6A00` text on `#000000` (canvas) | **7.31:1** | ✅ AAA |
| `#FF6A00` text on `#111318` (surface) | **6.47:1** | ✅ AA |
| `#E8491D` text on `#000000` (current accent) | 5.40:1 | ✅ AA |
| White text **on** `#FF6A00` fill | **2.87:1** | ❌ fails AA |

**The 2.87:1 figure in the docs is real, but it describes white-on-orange-fill,
not orange-as-accent.** As an accent on black, `#FF6A00` is *better* than the
current `#E8491D` — 7.31:1 vs 5.40:1.

## The actual constraint

Orange can be the accent hue, **except** it cannot be a filled-button background
with white text. That is the single failing case.

## Proposed ramp

Same three-step structure already in `colors.ts`, retuned to the orange hue:

| Token | Current | Proposed | Use | Contrast |
|---|---|---|---|---|
| `accent` | `#E8491D` | **`#FF6A00`** | icons, selected, large text | 7.31:1 on black (AAA) |
| `accentCta` | `#C93E17` | **`#C25200`** | filled CTA background | 4.67:1 with white (AA) |
| `accentPress` | `#B23511` | **`#B84D00`** | pressed state | 5.12:1 with white (AA) |
| `accentSoft` | `rgba(232,73,29,.16)` | `rgba(255,106,0,0.16)` | tinted fills | n/a |

`#C25200` is the first step down the orange hue where white text passes AA.

## Files that would change on apply

| File | Change |
|---|---|
| `src/design-system/colors.ts` | 4 accent tokens |
| `src/design-system/tokens.css` | regenerated via `npm run design:tokens` (never hand-edited — `verify-tokens` guards this) |
| `DESIGN.md` | principle 4, colour table, "What We Don't Do" |
| `DESIGN_SYSTEM.md` §2.3 | ramp table |
| `scripts/render-brand.mjs` | `ACCENT` / `ACCENT_DEEP` constants |
| `scripts/verify-tokens.mjs` | remove `#FF6A00` from `BANNED_BRAND_HEX`, add the two approved steps |
| regenerated output | `npm run pwa:brand` → 25 brand assets |

## Consequences to accept knowingly

1. **`test:visual` will fail broadly.** Every accent pixel changes across mobile
   and desktop baselines. This would be the first deliberate baseline update in
   the repo's history — every changed PNG must be inspected, and new baselines
   committed with the code.
2. **Contrast improves on text** (5.40 → 7.31:1) but **the CTA fill darkens**
   (`#C93E17` → `#C25200`), a visible change to every primary button.
3. **Penpot boards would need a full recolour** — all 501 shapes currently use
   `#E8491D`.

## The alternative (no change)

Keep `#E8491D`. It already passes AA at 5.40:1 on black. Choosing it keeps a
simpler single-hue story and avoids a 25-asset regeneration.

**The contrast claim in `DESIGN.md` should be corrected either way** — it
currently implies orange is unusable as an accent, which is not what the numbers say.