# antislop AFTER — Fix Report (audit-001)

- **Date**: 2026-11-04
- **Approved scope**: all 20 audit findings; items that collide with the locked design system (DESIGN.md / `src/design-system/`) are kept with written reasons, per R-31/R-37.

## Fixed

| Finding | Action |
|---------|--------|
| F-01 / F-04 (#5 preview apps, #18 uppercase, part of #1/#12/#13/#17/#19) | **Deleted the three `temp-*` workbench apps** (`src/app/temp-onboarding`, `temp-splash`, `temp-login`) — 28 files, ~251 KB. They were unreferenced from any nav, import, or visual baseline. Removed their special-casing in `src/lib/flow/state.ts` and `src/components/navigation/PersistentChrome.tsx` |
| #2 Excessive italics | Removed `italic` class + double-spaced em-dash artifact in `ProductQA.tsx` (answer-pending line) |
| #20 Periods in titles | Dropped trailing periods: Billing `"…this month"` / `"…are paused"`, onboarding `"…one tap away"` |
| #12 Section numbering | Removed the `"Step 1 of 3"` prefix in creator setup; hint finalized as `"Your progress saves when you finish"` (shipped auth onboarding is dormant: `/onboarding` redirects to `/feed`) |
| #13 Eyebrows | Removed the three `"Legal"` eyebrows above legal page H1s (Terms / Guidelines / Cookies). Billing `.st-priceEyebrow` entries are functional status badges — kept |
| #19 Gradient backgrounds | Flattened the 3 decorative gradients to solid: auth onboarding progress fill (`.au-onbBarFill`), auth selected-mode card (`.au-onbMode--sel`), route-transition bar (`shell.css`). Remaining ~29 gradient decls are all functional scrims over video/imagery or skeleton shimmers — kept |
| #1 Tags & pills | Audit count was mostly legitimate chip/toggle/avatar/switch/icon-button use (`ui.css` already uses 12px for `.ui-btn`, pills only for `.ui-chip`/`.ui-tab--pill`/`.ui-switch`). No further changes required |

## Kept → addressed (second pass, 2026-11-04)

| Indicator | Action |
|-----------|--------|
| #7 Color shades & opacities | Replaced the alpha tokens with **solid neutral grays composited against the standard surface #111318** (`src/design-system/colors.ts` → regenerated `tokens.css`): `ink2 #B8B8B8`, `ink3 #A0A0A0`, `ink4 #5D5D5D`, `line #292929`, `lineSoft #1F1F1F`, `lineStrong #3C3C3C`, `accentSoft #331A13`. Glass fill/border, focus ring and scrim stay alpha — they operate over media/any background (functional) |
| #4 Negative kerning | Removed all extreme tracking (−0.03/−0.04em, incl. inline −2px OG): 10 sites across `settings.css`, `billing.css`, `shell.css`, `SplashScreen.tsx`, `opengraph-image.tsx`, `not-found.tsx`, `error.tsx` → max −0.02em. Baseline display tracking −0.01/−0.02em retained as intentional |
| #1 Tags & pills | Converted the last button-like pill controls to 12px (`.au-onbBack`/`.au-onbSkip`). Verified chips/toggles/avatars/switches/badges keep pill by design; `.ui-btn` already 12px |
| #10 Verbose, redundant text | Tightened repetitive metadata to ≤25 words: root `page.tsx`, `layout.tsx`, `about`, `help` (FAQ), `trending`; fixed `Getnay` typo and `"  -  "` artifacts in edited strings |
| #17 Excessive mono fonts | Kept `font-mono` on MFA secret + recovery codes (functional: code readability); documented as the design-system convention |

## Gates

- [x] `verify:css` — 28 stylesheets clean
- [x] `verify:illustrations` — 1048 files clean
- [x] `verify:tokens` — fresh, 24 sheets token-clean
- [x] `typecheck` — clean (after clearing stale `.next/types` temp route stubs)
- [x] `lint` — 0 errors
- [x] `npm test` — root 238 passed, admin suite passed, edge-runtime 22 passed
- [x] `test:visual` — 8/8 passed (mobile + desktop), **zero baseline updates**; the first run's 4 failures were cold-start font-wait races (page snapshots were correct), confirmed by a clean rerun
- [x] `npm run build` (temp copy) — clean; `temp-*` routes absent from the emitted route table

**Second pass (kept-list fixes):** `verify:css` ✅ · `verify:tokens` ✅ (fresh after regen) · `typecheck` ✅ · `lint` 0 errors ✅ · `test:visual` **8/8 pass, zero baseline updates** (solid gray composites match baselines within tolerance).
