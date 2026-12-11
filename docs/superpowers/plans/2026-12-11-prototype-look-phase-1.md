# Prototype Look — Phase 1: Foundation + Feed Pilot

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Make getnayi.com look like the approved prototype — warm obsidian palette, coral accent, prototype feed composition — using the present app's real data, runtime and routes.

**Architecture:** Two layers change, and only two. (1) The design system: `src/design-system/colors.ts` + `spacing.ts` are the source of truth, `tokens.css` is generated from them, `DESIGN.md` records the lock. (2) The feed's *visual* layer: the existing `feednext.css` rules are restyled onto the prototype's values. `VideoSlide.tsx`, `CreatorBlock.tsx`, `ActionRail.tsx` and `ProductDock.tsx` markup stays structurally intact — their class names are pinned by four test files (`CreatorBlock.test.tsx`, `ProductDock.test.tsx`, `VideoSlide.memo.test.tsx`, `FeedTopBar.test.tsx`) and the production behaviours they carry (insight pill, clamped copy toggle, multi-product carousel, fresh click counts, coupon copy) are real features the prototype's simplified fixture markup does not have. No component prop changes, no geometry changes, no runtime changes. Nothing in `src/app/api`, `supabase/`, auth, billing or admin is touched.

**Tech Stack:** Next.js 15 App Router, TypeScript, plain CSS (not Tailwind utilities for the feed), Vitest, Playwright visual suite.

**Spec:** `docs/superpowers/plans/2026-12-03-drop-feed-redesign.md` (approved experience direction, untracked in the main tree) for the trust rules; the prototype at `C:\Users\venug\dev\getnayi-ui` (repo `chvenu143mn-sys/getnayi-ui-prototype`) is the visual source of record for every value below.

## Why this plan is Phase 1 only

The prototype has 151 routes; production has 80 pages. One plan covering both is not reviewable and would replicate a bad first decision 80 times. This is the foundation plus the surface where "visual only" is hardest — the feed, which carries the most behaviour tests. Phase 2 (auth, settings, profile, discovery, creator/brand) gets its own plan *after* the feed look is approved on real hardware.

## What "visual only" means here, precisely

- **Allowed:** palette tokens, radius tokens, `DESIGN.md`, CSS rules for `.fn-*`, `.sh-*`, `.ui-*` surfaces, scrims, shadows, typography weights/sizes/letter-spacing, spacing inside a component.
- **Not allowed:** changing a component's props, changing which elements render, removing a feature (insight pill, copy toggle, carousel, coupon), changing geometry numbers, changing data flow, renaming a class that a test asserts.
- **One deliberate composition deviation:** the prototype stacks the product ticket *below* the creator block inside a foot column. Production's `geometry.ts` reserves the ticket's space *above* the creator block (`contentBlockMaxBottom = dockTop - contentGapToDock`), and `VideoSlide` positions each absolute. This phase keeps production's stacking (ticket above creator block) and adopts the prototype's ticket *treatment* instead. Moving the stack would require geometry/runtime changes the phase forbids. Note this in the PR body.

## Global Constraints

- Prototype palette is the new design of record: canvas `#0B0B0D`, surfaces `#17171B` / `#27272D` / `#31313A`, text `#F5F3EF` / `#CBC9C3` / `#A3A19C` / `#94928D`, accent `#FF5A3D`, accent-deep `#E2482C`, like `#FF3D6B`.
- Radius: `rsm 6px`, `rmd 10px`, `rlg 16px`, `full 9999px`.
- `tokens.css` is GENERATED. Never hand-edit it. Change `colors.ts`/`spacing.ts`, then run `npm run design:tokens`. `npm run verify:tokens` fails on a stale or hand-edited file.
- No raw hex in component CSS or inline styles. Values come from `var(--color-*)` / `var(--radius-*)`. The verifier scans TSX `style={{}}` objects and colour-bearing CSS declarations; `rgba()` is permitted in CSS but not as a *custom-property colour value*.
- Filled CTAs are `#0B0B0D` ink on `#FF5A3D` (6.35:1). White on coral is 3.1:1 and fails AA — never reintroduce it.
- `ink4` currently has **zero call sites** outside `colors.ts`/`tokens.css`. No consumer migration is needed; it simply gains a readable value.
- The feed has **no pixel baseline**. `visual/auth-pages.visual.spec.ts` holds 8 PNGs (login, signup, forgot-password, login/mfa × mobile/desktop); `visual/layout.visual.spec.ts` is contract assertions only, no images. So the visual gate re-baselines 8 auth PNGs, and the feed is proved by manual before/after screenshots.
- Prototype data is fixtures. Production keeps `FeedVideo` / `Product` and existing helpers (`formatPrice`, `formatCount`, `destinationDomain`). No new mock numbers, no invented copy.
- Trust rules from the approved Drop Feed spec: no fabricated verification, stock, urgency, viewer counts, or savings. Unknown logistics read as unknown.
- The main tree `C:\Users\venug\OneDrive\Desktop\SHRISTY` has uncommitted user files. This work happens in the worktree `C:\Users\venug\dev\getnayi-restyle` on branch `design/prototype-look`. Never copy, stash, revert or commit anything from the main tree.
- No deploy, no merge, no Vercel action in this phase.

## Review Focus

Conditions the spec implies but no test exercises, most likely to bite first:

1. **Long creator handles and long product names** — a 24-character handle must not push the Follow pill off-slide at 360px; a long product title must ellipsis without moving the Shop pill.
2. **A video with no product** — the dock is absent; the creator block must close the gap (geometry already handles this via `dockBottom === null`; verify it looks intentional, not broken).
3. **A video with several products** — the carousel (`fn-dock-track`, dots, swipe) must survive the ticket restyle; the light ticket must not swallow the dots.
4. **Paused / autoplay-blocked playback** — production has no `.fn-paused`; do not invent one. Verify the existing state affordances still sit correctly on the new scrim.
5. **Sheets open over the feed** — scrim becomes warm obsidian; `.fn-snap` stays `inert`; the ticket must not stay focusable behind the sheet.

---

## File Structure

**Design system (source of truth):**

| File | Responsibility |
|---|---|
| `src/design-system/colors.ts` | Palette tokens. The only file a human edits for colour. |
| `src/design-system/spacing.ts` | Radius ramp (`rsm/rmd/rlg/full`) + shadows + motion. |
| `src/design-system/tokens.css` | GENERATED custom properties. Never hand-edited. |
| `src/design-system/tokens.test.ts` | Create: contrast assertions for every ink/accent pairing that carries text. |
| `DESIGN.md` | Written lock: palette, radius, accent-ink rule, product-ticket rule. |

**Feed presentation (CSS only; markup preserved):**

| File | Responsibility |
|---|---|
| `src/features/feednext/feednext.css` | All slide, rail, creator, dock, scrim and chrome rules. |
| `src/features/feednext/components/*.tsx` | **Untouched** except where noted in Task 4 Step 3 (no markup change planned). |
| `src/features/feednext/geometry.ts` | **Untouched.** |

**Evidence (not shipped):** `docs/design/2026-12-11-prototype-look/` — before/after PNGs at 390×844 and 1440×900.

---

### Task 1: Prove the suite is green and capture the "before" evidence

**Files:**
- Create: `docs/design/2026-12-11-prototype-look/before-390.png`
- Create: `docs/design/2026-12-11-prototype-look/before-1440.png`
- Create: `docs/design/2026-12-11-prototype-look/README.md`

**Interfaces:**
- Consumes: the worktree at `6b5442dc`, no code changes.
- Produces: a green baseline plus two reference screenshots.

- [ ] **Step 1: Link dependencies into the worktree**

```powershell
# The main tree already has node_modules; junction it instead of a second install.
New-Item -ItemType Junction -Path "C:\Users\venug\dev\getnayi-restyle\node_modules" -Target "C:\Users\venug\OneDrive\Desktop\SHRISTY\node_modules"
New-Item -ItemType Junction -Path "C:\Users\venug\dev\getnayi-restyle\apps\admin\node_modules" -Target "C:\Users\venug\OneDrive\Desktop\SHRISTY\apps\admin\node_modules"
```

If a target does not exist, run `npm ci` in that directory instead.

- [ ] **Step 2: Confirm the untouched suites are green**

```bash
npm run typecheck
npm test
```

Expected: clean typecheck; all Vitest suites pass. If either fails on the untouched tree, stop — the branch is not starting from a green base.

- [ ] **Step 3: Capture the two before screenshots**

Run `npm run dev` in a second terminal, then:

```bash
npx playwright screenshot --viewport-size=390,844 --wait-for-timeout=4000 http://127.0.0.1:3000/feed docs/design/2026-12-11-prototype-look/before-390.png
npx playwright screenshot --viewport-size=1440,900 --wait-for-timeout=4000 http://127.0.0.1:3000/feed docs/design/2026-12-11-prototype-look/before-1440.png
```

The feed needs a signed-out session (the default). If `/feed` requires data that is absent locally, use `/` — it renders the feed.

- [ ] **Step 4: Write the evidence README**

```markdown
# Prototype look — Phase 1 evidence

| File | Viewport | Commit | Notes |
|---|---|---|---|
| before-390.png | 390x844 | 6b5442dc | production feed, requirement-vermillion palette |
| before-1440.png | 1440x900 | 6b5442dc | production feed, desktop rail visible |
| after-390.png | 390x844 | <sha> | prototype composition, warm obsidian palette |
| after-1440.png | 1440x900 | <sha> | prototype composition + container-driven rail |

The rail appears at >=952px viewport and stays hidden below it. That is
`src/features/feednext/geometry.ts` + `@container fn-feed`, not a breakpoint;
it must not change in this phase.
```

- [ ] **Step 5: Commit the evidence**

```bash
git add docs/design/2026-12-11-prototype-look
git commit -m "docs(design): capture the pre-restyle feed baseline"
```

---

### Task 2: Make the prototype palette and radius the design of record

**Files:**
- Modify: `src/design-system/colors.ts`
- Modify: `src/design-system/spacing.ts` (radius block only)
- Regenerate: `src/design-system/tokens.css` (via script only)
- Modify: `DESIGN.md`
- Test: `src/design-system/tokens.test.ts` (create)

**Interfaces:**
- Consumes: nothing.
- Produces: every `--color-*` / `--radius-*` value the rest of the phase reads. No component API changes.

- [ ] **Step 1: Write the failing contrast test**

```ts
// src/design-system/tokens.test.ts
import { describe, expect, it } from "vitest";
import { colors } from "./colors";

function luminance(hex: string): number {
  const v = hex.replace("#", "");
  const [r, g, b] = [0, 2, 4].map((i) => {
    const c = parseInt(v.slice(i, i + 2), 16) / 255;
    return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function ratio(fg: string, bg: string): number {
  const [hi, lo] = [luminance(fg), luminance(bg)].sort((a, b) => b - a);
  return (hi + 0.05) / (lo + 0.05);
}

describe("design tokens carry readable pairings", () => {
  it.each([
    ["ink", colors.ink],
    ["ink2", colors.ink2],
    ["ink3", colors.ink3],
    ["ink4", colors.ink4],
    ["accent", colors.accent],
  ])("%s is AA on the canvas", (_name, value) => {
    expect(ratio(value as string, colors.bg)).toBeGreaterThanOrEqual(4.5);
  });

  it("filled CTA ink is AA on the accent fill and on the pressed fill", () => {
    expect(ratio(colors.accentInk, colors.accentCta)).toBeGreaterThanOrEqual(4.5);
    expect(ratio(colors.accentInk, colors.accentPress)).toBeGreaterThanOrEqual(4.5);
  });

  it("accent text is AA on the elevated surface", () => {
    expect(ratio(colors.accent, colors.surface2)).toBeGreaterThanOrEqual(4.5);
  });
});
```

- [ ] **Step 2: Run it to watch it fail**

```bash
npx vitest run src/design-system/tokens.test.ts
```

Expected: FAIL — old `ink4` `#5D5D5D` is ~2.7:1 on `#000000`.

- [ ] **Step 3: Replace the palette in `colors.ts`**

```ts
export const colors = {
  bg: "#0B0B0D",                 // prototype --obsidian (was #000000)
  surface: "#17171B",            // prototype --charcoal (was #111318)
  surface2: "#27272D",           // prototype --elevated (was #18191F)
  surface3: "#31313A",           // prototype elevation step 3 (was #1E1F26)
  surfaceElevated: "#3A3A44",    // one plane above surface3 (was #1F2128)
  ink: "#F5F3EF",                // prototype --text (warm white, was #FFFFFF)
  ink2: "#CBC9C3",               // prototype --text-2 (was #B8B8B8)
  ink3: "#A3A19C",               // prototype --text-3 (was #A0A0A0)
  ink4: "#94928D",               // prototype --text-4 (~6.3:1 on bg, was #5D5D5D)
  line: "#272728",               // solid composite, no alpha stacking
  lineSoft: "#19191B",
  lineStrong: "#515151",
  accent: "#FF5A3D",             // prototype --accent; 6.35:1 on bg
  accentOnDark: "#FF7A52",       // AA foreground for small text with headroom
  accentCta: "#FF5A3D",          // filled CTA background — ink is DARK
  accentPress: "#E2482C",        // prototype --accent-deep (4.87:1 vs dark ink)
  accentHover: "#FF5A3D",
  accentInk: "#0B0B0D",          // dark ink on coral: 6.35:1. White is 3.1:1 — never.
  accentSoft: "#3B1912",         // prototype --accent-tint
  error: "#E5484D",
  success: "#30A46C",
  save: "#F5C518",
  like: "#FF3D6B",               // prototype --like (was #FE2C55)
  verified: "#CBC9C3",           // warm neutral, matches prototype text-2
  glassFill: "rgba(245,243,239,0.12)",
  glassBorder: "rgba(245,243,239,0.15)",
  focusRing: "rgba(245,243,239,0.9)",
  scrim: "rgba(11,11,13,0.55)",
} as const;
```

- [ ] **Step 4: Tighten the radius ramp in `spacing.ts`**

```ts
export const radius = {
  rsm: "6px",      // was 8px — prototype small
  rmd: "10px",     // was 12px — prototype card/button
  rlg: "16px",     // unchanged — prototype large
  full: "9999px",
};
```

- [ ] **Step 5: Regenerate and verify the CSS properties**

```bash
npm run design:tokens
npm run verify:tokens
```

Expected: `tokens.css` regenerated; `verify:tokens` exits 0. If it flags a raw hex in a consumer, fix the consumer, not the gate.

- [ ] **Step 6: Run the contrast test again**

```bash
npx vitest run src/design-system/tokens.test.ts
```

Expected: PASS.

- [ ] **Step 7: Update `DESIGN.md`**

Replace the palette and radius rows and add:

```markdown
## Accent ink

Filled primary CTAs are #0B0B0D ink on #FF5A3D (6.35:1), pressed #E2482C (4.87:1).
White on coral is 3.1:1 and fails AA; the previous white-on-vermillion pairing is retired
with the vermillion palette. Icon and large-text use of the accent is unrestricted at
6.35:1 on the canvas.

## Product ticket

A product card may carry one accent-filled affordance (the Shop pill). It may not carry a
second accent element, and no accent fill appears anywhere else on a slide.
```

- [ ] **Step 8: Commit**

```bash
git add src/design-system DESIGN.md
git commit -m "feat(design): adopt the prototype palette and radius as the design of record"
```

---

### Task 3: Restyle the feed slide onto the prototype composition

**Files:**
- Modify: `src/features/feednext/feednext.css` only.
- Do **not** modify: `VideoSlide.tsx`, `CreatorBlock.tsx`, `ActionRail.tsx`, `ProductDock.tsx`, `geometry.ts`, `FeedSnap.tsx`.

**Interfaces:**
- Consumes: the new `--color-*` / `--radius-*` tokens.
- Produces: identical markup and props; new visual values for `.fn-slide`, `.fn-scrim-*`, `.fn-content`, `.fn-creator-*`, `.fn-follow-btn*`, `.fn-copy-well`, `.fn-title`, `.fn-desc`, `.fn-copy-toggle`, `.fn-chip*`, `.fn-dock*`, `.fn-product-*`, `.fn-rail*`.

- [ ] **Step 1: Read the current slide rules before editing**

```bash
sed -n '90,960p' src/features/feednext/feednext.css
```

Note the local token aliases at the top (`--fn-*`) and repoint them at the new tokens (including `--fn-rmd: var(--radius-rmd)`, not a literal `12px`).

- [ ] **Step 2: Warm the scrims and the canvas**

The production scrim is a black cut; the prototype fades into the warm canvas. Change only the colour stops, not the gradients' geometry:

```css
.fn-scrim-top {
  background: linear-gradient(to bottom, rgba(11, 11, 13, 0.72), rgba(11, 11, 13, 0));
}
.fn-scrim-bottom {
  background: linear-gradient(to top, rgba(11, 11, 13, 0.86), rgba(11, 11, 13, 0));
}
```

- [ ] **Step 3: Restyle the creator block to the prototype's type and pill**

Keep every element and class. Apply the prototype's sizes/weights:

```css
.fn-content { gap: 7px; }
.fn-creator-row { gap: 9px; align-items: center; }
.fn-creator-name {
  font-size: 14px; font-weight: 700; letter-spacing: -0.01em; line-height: 1.2;
  color: var(--color-ink);
  text-shadow: 0 1px 10px rgba(0, 0, 0, 0.6);
}
.fn-creator-link span[style] { color: var(--color-ink3); }
.fn-follow-btn {
  flex: none; height: 36px; padding: 0 13px;
  display: inline-flex; align-items: center;
  border: 1.4px solid rgba(245, 243, 239, 0.62);
  border-radius: var(--radius-full);
  background: transparent; color: var(--color-ink);
  font-size: 12px; font-weight: 650;
  text-shadow: 0 1px 10px rgba(0, 0, 0, 0.6);
}
.fn-follow-btn.following {
  border-style: dashed; border-color: rgba(245, 243, 239, 0.2); color: var(--color-ink3);
}
.fn-follow-btn.primary {
  background: var(--color-accent); color: var(--color-accent-ink); border-color: transparent;
}
```

Do not remove `.fn-follow-btn::after` (the expanded hit area) or the `.primary`/`.neutral`/`.following` states — the component chooses them.

- [ ] **Step 4: Restyle the copy well and chips**

```css
.fn-title { font-size: 13.5px; line-height: 1.42; font-weight: 500; letter-spacing: -0.005em; color: var(--color-ink); text-shadow: 0 1px 10px rgba(0, 0, 0, 0.6); }
.fn-desc { font-size: 13px; line-height: 1.42; color: var(--color-ink2); text-shadow: 0 1px 10px rgba(0, 0, 0, 0.6); }
.fn-chip { background: var(--color-glass-fill); border: 1px solid var(--color-glass-border); color: var(--color-ink); font-size: 11.5px; font-weight: 600; }
```

Keep `.fn-copy-well--clamped`/`--expanded`, the `feed-copy-well` testid is in the component and untouched.

- [ ] **Step 5: Give the product dock the prototype's light ticket**

Keep `.fn-product-card`, `.fn-product-meta`, `.fn-product-facts`, `.fn-product-clicks`, `.fn-product-cta` and the `::after` stretch layer exactly — the tests assert them. Change paint and geometry only:

```css
.fn-dock { height: 88px; }             /* geometry.ts dockHeight — CHANGE BOTH TOGETHER */
.fn-product-card {
  position: relative;                   /* pinned by ProductDock.test.tsx */
  display: flex; align-items: center; gap: 9px;
  padding: 8px 9px;
  background: var(--color-ink); color: var(--color-bg);
  border-radius: var(--radius-rmd);
  box-shadow: 0 8px 28px rgba(0, 0, 0, 0.45);
  text-align: left;
}
.fn-product-img { width: 40px; height: 40px; flex: none; border-radius: var(--radius-rsm); object-fit: cover; }
.fn-product-title { font-size: 12.5px; font-weight: 700; letter-spacing: -0.01em; color: var(--color-bg); }
.fn-product-store, .fn-product-price { color: var(--color-bg); }
.fn-product-mrp { color: var(--color-bg); opacity: 0.66; }
.fn-product-discount { color: var(--color-accent-press); }
.fn-product-clicks { color: var(--color-bg); opacity: 0.62; }
.fn-product-cta {
  flex: none; height: 32px; padding: 0 11px 0 13px;
  display: inline-flex; align-items: center; gap: 2px;
  background: var(--color-accent); color: var(--color-accent-ink);
  border-radius: var(--radius-full);
  font-size: 12px; font-weight: 650;
}
.fn-product-cta::after { inset: 0; }    /* pinned by ProductDock.test.tsx */
.fn-product-card .ui-coupon { z-index: var(--z-overlay); }  /* pinned */
```

`.fn-dock-dots` sits outside the card and keeps its current colours for the video ground.

- [ ] **Step 6: Restyle the action rail**

```css
.fn-rail { gap: 4px; align-items: center; }
.fn-rail-btn { width: 44px; min-height: 44px; padding: 6px 0 4px; background: transparent; border: 0; color: var(--color-ink); text-shadow: 0 1px 10px rgba(0, 0, 0, 0.6); }
.fn-rail-icon { width: 23px; height: 23px; stroke-width: 1.9; filter: drop-shadow(0 1px 6px rgba(0, 0, 0, 0.45)); }
.fn-rail-count { margin-top: 1px; font-size: 11px; font-weight: 650; font-variant-numeric: tabular-nums; }
.fn-rail-icon.liked { color: var(--color-accent); }
.fn-rail-icon.saved { color: var(--color-save); }
.fn-rail-btn--sound { color: var(--color-ink3); }
.fn-rail-btn--sound[aria-pressed="true"] { color: var(--color-ink); }
```

Do not add `fill: currentColor` to the whole rail — only heart/bookmark are filled states in the component (`fill={state.liked ? "currentColor" : "none"}`); the sound icon must stay line-only.

- [ ] **Step 7: Prove behaviour is unchanged**

```bash
npx vitest run src/features/feednext
npx tsc --noEmit
```

Expected: all feed tests pass; typecheck clean. `ProductDock.test.tsx` re-reads `feednext.css` and asserts the three pinned selectors — this is the proof the restyle did not break the stretch layer or the coupon stacking.

- [ ] **Step 8: Commit**

```bash
git add src/features/feednext/feednext.css
git commit -m "feat(feed): restyle the slide onto the prototype language"
```

---

### Task 4: Restyle chrome, desktop rail and sheets

**Files:**
- Modify: `src/features/feednext/feednext.css`
- Modify: `src/features/feednext/FeedNextClient/parts/FeedChrome.tsx` only if it hardcodes a colour
- Modify: `src/features/feednext/components/FeedDesktopSide.tsx` only if it hardcodes a colour
- Modify: `src/components/ui/*` / `src/components/ShareSheet.tsx` only for raw-hex fixes flagged by `verify:tokens`

**Interfaces:**
- Consumes: tokens.
- Produces: chrome that floats on the warm canvas; desktop rail cards in the ticket treatment; sheets on the new scrim.

- [ ] **Step 1: Find every literal that must become a token**

```bash
grep -n "#[0-9A-Fa-f]\{6\}\|rgba(255, *255, *255" src/features/feednext/feednext.css src/features/feednext/FeedNextClient/parts/FeedChrome.tsx src/features/feednext/components/FeedDesktopSide.tsx
```

Every hit becomes `var(--color-*)`. White-alpha rims become `rgba(245,243,239,*)`; glass fills stay `var(--color-glass-fill)`.

- [ ] **Step 2: Top bar and tabs**

```css
.fn-topbar { background: transparent; }
.fn-fresh-dot { width: 7px; height: 7px; background: var(--color-accent); box-shadow: 0 0 0 2px rgba(11, 11, 13, 0.6); }
.fn-tab[aria-selected="true"] { color: var(--color-ink); }
.fn-tab[aria-selected="false"] { color: var(--color-ink3); }
```

- [ ] **Step 3: Desktop rail**

`FeedDesktopSide` renders product cards beside the stage at ≥952px. Give them `background: var(--color-surface)`, `border-radius: var(--radius-rmd)`, `color: var(--color-ink)` / `var(--color-ink2)`, and one accent pill for the open action. Keep the existing nesting (there is a `FeedDesktopSide.nesting.test.tsx` — read it first and preserve the structure it asserts).

- [ ] **Step 4: Sheets and scrim**

Open comments and the product sheet at 390×844. The scrim must be `rgba(11,11,13,0.55)`, the sheet surface `var(--color-surface2)`, and `.fn-snap` must remain `inert` behind it (existing `FeedSnap` behaviour — verify, do not change).

- [ ] **Step 5: Commit**

```bash
git add src/features/feednext src/components
git commit -m "feat(feed): chrome, desktop rail and sheets on the warm canvas"
```

---

### Task 5: Re-baseline the visual suite and run the full gate

**Files:**
- Modify: `visual/auth-pages.visual.spec.ts-snapshots/*-win32.png` (regenerated; every changed PNG inspected)
- Create: `docs/design/2026-12-11-prototype-look/after-390.png`
- Create: `docs/design/2026-12-11-prototype-look/after-1440.png`

**Interfaces:**
- Consumes: everything from Tasks 2–4.
- Produces: a branch that passes the `AGENTS.md` completion gate.

- [ ] **Step 1: Run the suite and read the diff**

```bash
npm run test:visual
```

Expected: FAIL on the 8 auth snapshots (palette/radius change globally). `layout.visual.spec.ts` is contract-only and must keep passing — if it fails, a control shrank below 40px or overflow appeared, which is a real regression, not a baseline issue.

- [ ] **Step 2: Re-baseline deliberately**

```bash
npm run test:visual:update
git status --short visual/
```

Expected: only the 8 `auth-pages` PNGs change. Any other file changing is a bug.

- [ ] **Step 3: Inspect every changed PNG**

Open each one. Reject the update if you see: white-on-coral CTA text, a pure-black canvas (the palette did not apply), a raw-hex surface, clipped content, or an accent applied to more than the single primary CTA.

- [ ] **Step 4: Capture the after screenshots**

```bash
npx playwright screenshot --viewport-size=390,844 --wait-for-timeout=4000 http://127.0.0.1:3000/feed docs/design/2026-12-11-prototype-look/after-390.png
npx playwright screenshot --viewport-size=1440,900 --wait-for-timeout=4000 http://127.0.0.1:3000/feed docs/design/2026-12-11-prototype-look/after-1440.png
```

- [ ] **Step 5: Run the full gate**

```bash
npm run typecheck
npm run lint
npm run verify:css
npm run verify:illustrations
npm run verify:tokens
npm test
npm run test:visual
```

Expected: all clean; `test:visual` passes against the new baselines with zero further updates.

- [ ] **Step 6: Build in a temp copy**

```bash
robocopy . C:\Users\venug\AppData\Local\Temp\opencode\restyle-build /E /XD node_modules .next .git
cd C:\Users\venug\AppData\Local\Temp\opencode\restyle-build
npm ci
npm run build
```

Expected: production build succeeds. (The worktree is outside OneDrive, but the AGENTS.md build-in-temp rule is the standing gate for structural CSS changes.)

- [ ] **Step 7: Commit the baselines and evidence**

```bash
git add visual docs/design/2026-12-11-prototype-look
git commit -m "test(visual): re-baseline for the prototype look and record evidence"
```

- [ ] **Step 8: Report**

Post the two after PNGs, the list of re-baselined snapshots with one line each on why it moved, and the gate output. No deploy, no merge.

---

## Deliberately out of Phase 1

- Auth, settings, profile, discovery, creator/brand, legal, admin — Phase 2+ plans.
- Any route, query, RPC, migration or `database.types.ts` change.
- Any component prop, markup or class-name change.
- Any `geometry.ts` change, including the mobile `railRightInset` (the prototype's 6px is a CSS position, and the rail already uses `right: 0` with `contentRightInset` accounting for the gap).
- The prototype's fixture content and localStorage engagement model.
- Fonts: the prototype already uses Geist, same as production.
- Motion: the prototype's `--dur-1`/`--dur-2` map onto production's `--dur-micro` (90ms) and `--dur-state` (150ms). No third scale.
