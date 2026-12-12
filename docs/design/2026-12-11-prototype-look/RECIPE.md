# Restyle recipe — prototype grammar (shared contract)

Read this before touching any surface. It is the contract the whole branch uses;
`docs/DESIGN.md` and `src/design-system/` still win over anything here.

## What we are doing

The prototype at `C:\Users\venug\dev\getnayi-ui` is the design of record. Production
screens are being rebuilt in its warm-obsidian grammar: same layout logic, same
type scale, same spacing rhythm, same component shapes. This is NOT a recolour.
Where the prototype has no equivalent of a production feature, keep the production
feature and restate the prototype's primitives so it looks native to the same system.
No new features, no route changes, no Supabase/query changes.

## Hard rules

1. **Tokens only.** Colour, radius, spacing, z-index come from `src/design-system/`
   (`colors`, `spacing`, `typography`, `zIndex`) or CSS vars `--color-*`, `--radius-*`,
   `--z-*`, `--dur-*`, `--ease-*`. No raw hex in declarations. `rgba()` of a token is
   also rejected — use `color-mix(in srgb, var(--color-ink) 30%, transparent)`.
   `npm run verify:tokens` enforces this.
2. **No new global CSS.** Every surface keeps its own stylesheet. Per-surface prefixes.
   Do not edit `src/app/globals.css`, `src/design-system/tokens.css` (generated),
   `src/features/*/*.css` you were not assigned, or any other surface's files.
3. **No `!important`, no inline styles** except genuinely dynamic values (progress
   transforms, measured sizes). Everything else is a class.
4. **Type:** `var(--font-display)` (Bricolage Grotesque) for headlines, names,
   numbers; `var(--font-body)` (Instrument Sans) for everything else. Display
   grammar: `font-weight:800; font-variation-settings:"wdth" 92,"opsz" 32;
   letter-spacing:-0.035em; line-height:0.92`. Numbers get `"wdth" 90` +
   `font-variant-numeric: tabular-nums`.
5. **One accent** (`--color-accent` `#FF5A3D`), filled CTAs only, with dark ink
   (`--color-accent-ink`). Never light text on coral.
6. **Icons:** `lucide-react`, 1.5–1.75 stroke, monochrome (`currentColor`).
   No custom illustrations, no emoji, no gradients-as-decoration.
7. **Accessibility kept:** every `aria-*`, label, role and keyboard handler that
   exists today survives. `:focus-visible` outline uses `var(--color-focus-ring)`.
8. Keep all copy in production's voice; do not import prototype placeholder text.

## Stylesheet recipe (copy this shape exactly)

```css
/* <Surface> — prototype grammar from <prototype stylesheet + page>. */

.<prefix>-root {
  --xx-bg: var(--color-bg);
  --xx-surface: var(--color-surface);
  --xx-surface-2: var(--color-surface-2);
  --xx-surface-3: var(--color-surface-3);
  --xx-ink: var(--color-ink);
  --xx-ink-2: var(--color-ink-2);
  --xx-ink-3: var(--color-ink-3);
  --xx-ink-4: var(--color-ink-4);
  --xx-line: var(--color-line);
  --xx-line-strong: var(--color-line-strong);
  --xx-accent: var(--color-accent);
  --xx-accent-press: var(--color-accent-press);
  --xx-accent-ink: var(--color-accent-ink);
  --xx-accent-soft: var(--color-accent-soft);
  --xx-like: var(--color-like);
  --xx-danger: var(--color-error);
  --xx-radius-sm: var(--radius-rsm);
  --xx-radius-md: var(--radius-rmd);
  --xx-radius-lg: var(--radius-rlg);
  --xx-pill: var(--radius-full);
  --xx-font: var(--font-body);
  --xx-display-font: var(--font-display);

  box-sizing: border-box;
  max-width: 520px;
  margin: 0 auto;
  min-height: 100dvh;
  padding-bottom: calc(63px + env(safe-area-inset-bottom) + 12px);
  background: var(--xx-bg);
  color: var(--xx-ink);
  font-family: var(--xx-font);
  -webkit-font-smoothing: antialiased;
}

.<prefix>-root *,
.<prefix>-root *::before,
.<prefix>-root *::after { box-sizing: border-box; }

.<prefix>-root button { font-family: inherit; }
.<prefix>-root a { color: inherit; text-decoration: none; }
.<prefix>-root :focus-visible { outline: 2px solid var(--color-focus-ring); outline-offset: 2px; }
```

- Format: two-space indent, one declaration per line, spaced braces, LF endings.
- Mobile is the base. `@media (min-width: 768px)` only widens/reflows the same
  composition (sidebar gutter, wider measure), it does not restyle.
- The app already provides `SideNav` at ≥768 and bottom nav below; the page CSS
  should not re-implement chrome.
- Alias names are local to the surface (`--xx-*`). Never redeclare `--color-*`.
- Rules/separators: 1px `color-mix(in srgb, var(--color-ink) 12%, transparent)`;
  strong rule 1.5px at 30%. Prefer aliased vars.
- Card surface: `var(--xx-surface-2)`, radius `var(--xx-radius-md)`, 1px hairline border.
- Section head: 18px / weight 700–750 / `font-variation-settings:"wdth" 94` /
  letter-spacing −0.025em. Eyebrow: 11px, weight 650, +0.08em tracking, `--xx-ink-3`.

## The prototype kit

`src/styles/kit.css` in the prototype defines `kx-*`, `.page`, `.display`, `.num`,
`.masthead`, `.rule*`, `.btn`, `.poster`, `.ava`, `.verified`, `.eyebrow`, `.sr`.
Production has no such global kit — each surface restates the primitives it uses
under its own prefix. Read the prototype page you are porting and the kit blocks it
relies on, then write those primitives locally.

## Mastheads / top bars

Sticky, `top: 0`, height 50px (`--xx-top-h`), background `var(--color-surface-2)`,
flex space-between, `gap: 12px`, padding 0 12px, border-bottom hairline, `z-index:
var(--z-header)`. Back control: 44×44 circular, `--xx-ink-2`, hover `--xx-surface-3`.
Title: display font, 15px, weight 700. `env(safe-area-inset-top)` padding on mobile.

## Gates before you report

```
npx tsc --noEmit
npm run lint
npm run verify:css
npm run verify:tokens
npm run verify:illustrations
npx vitest run <your feature folder>
```

Then audit classes: every class your TSX emits exists in your CSS, and every class in
your CSS is emitted. Dead CSS is a defect. Report: files changed, the prototype
sources consulted, per-screen layout decisions, gate output, and anything you left
unported with the reason.

## Don't

- Don't `git add`/`git commit`/`git stash`/branch. The integrator commits.
- Don't run `npm run test:visual` or `:update`.
- Don't touch another group's files, `apps/admin`, `apps/mobile`, or migrations.
- Don't delete production features the prototype lacks; restyle them instead.
