# UI, accessibility & interaction

Phases 16/18–20 (interaction and a11y parts; viewport matrix is in `RESPONSIVE.md`).

## Landmarks & headings — `PARTIAL`

| Page | `<main>` | Notes |
|---|---|---|
| `/login`, `/signup` | **yes** (`<main class="au-root">`) | |
| `/settings` | **NO** | a11y snapshot shows only `nav ×2` + `header` → **finding U1** |
| feed / discover / profile | not snapshotted in this pass | |

- Page headings exist and are unique per view: *Welcome back*, *Create account*,
  *From video to product in one tap*, *Settings*, *Want to create content?*.
- The sign-out sheet exposes an `h3` (*Sign out?*) inside a `role="dialog"`-like
  panel (`ui-sheet-panel`), with *Cancel* and a destructive *Sign out*.

**U1 — `/settings` has no `<main>` landmark** (MEDIUM). No skip-target and no main
region for screen readers on one of the most-used surfaces.

## Keyboard — `VERIFIED`

- **Tab order** on login and signup follows the visual order.
- Settings rows are real `<button class="st-row">` elements → Enter/Space work.
  They are not `<div onclick>`s.
- Onboarding: *Skip* and *Next* are buttons; the terms checkbox toggles from the
  keyboard.
- The sign-out confirmation is a real dialog with a focusable *Cancel* escape path.
- Disabled controls are genuinely `disabled` (e.g. MFA generate at `opacity: 0.45`),
  so they are skipped by tab order rather than firing no-op handlers.

## Focus & invalid states — `VERIFIED`

- Invalid fields receive `aria-invalid="true"` (email, password on login; the four
  signup fields).
- Focus is not stolen on error (active element remained `BODY` after an empty
  submit) — errors are announced via `role="alert"` instead.

## Live regions — `FIXED` (F3)

Seven error surfaces were missing `role="alert"`; all now announce. Verified for
login field errors, login form error, login rate-limit, all four signup field errors,
the signup terms error, the upload no-video error, and the onboarding username hint.

## Styling / design-system conformance — `STATICALLY REVIEWED + gates`

- `verify:css` (24 stylesheets), `verify:tokens`, `verify:illustrations` (726 files)
  all pass — no raw-hex creep in stylesheets, no custom illustrations, no
  raster art under `src/`.
- `test:visual` 10/10 with **zero** updated baselines: login, signup, onboarding,
  forgot-password and offline are pixel-identical to the committed baselines on both
  mobile and desktop.
- Known exception: `AppBoot.tsx` uses inline hex (`#000000`, `#FFFFFF`, `#FF6A00`,
  `#D7D9DE`) for its full-screen overlay. It is component-scoped, not a stylesheet,
  so `verify:tokens` does not see it. Cosmetic debt, not a gate failure.

## Dev-only surface — `VERIFIED`

The reticle HUD (`reticle-dev.tsx`) early-returns unless `NODE_ENV === 'development'`.
It was visible during the audit (including an `1 Issue` console badge that became
part of a visual diff) and must not ship — confirmed absent from production markup.

## Findings

| # | Severity | Finding |
|---|---|---|
| U1 | MEDIUM | `/settings` renders no `<main>` landmark. |
| U2 | LOW | Stale `role="alert"` errors persist in the DOM after navigating to another settings section (e.g. *New passwords don't match.* remained while the MFA section was open). Clear errors on section change. |
| U3 | LOW | `EmptyState` is unused; 14/25 empty states ship without a CTA (`EMPTY.md`). |
| U4 | INFO | `AppBoot` overlay uses raw inline hex instead of design tokens. |

## Not covered in this pass

- Full axe/WCAG audit of every route
- Colour-contrast measurement (blocked for media surfaces by the Bunny outage)
- Screen-reader walkthrough (NVDA/VoiceOver)
- Reduced-motion verification
