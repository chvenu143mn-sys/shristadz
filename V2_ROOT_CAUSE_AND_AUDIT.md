# GETNAYI V2 — ROOT-CAUSE ANALYSIS + AUDIT

Status: investigation complete. No UI implementation until the new direction is approved.
Scope: why `/v2` failed, what the old system actually contains, what the skills did and did not do, and the corrective architecture.

---

## 1. What was built and why it was rejected

`/v2` was a component showcase: a token demo page with Buttons, Chips, Cards, Inputs, Switches, Skeletons, EmptyStates, TopBar, TabBar, ActionRail, Sheet. It was built backwards — tokens first, components second, no real user task, no real screen, no real content.

The user rejected it for:
- Buttons stretched into thin horizontal bars.
- Full-width buttons where they made no sense.
- Action rail clipped, too close to edge, counters colliding.
- Bottom navigation collides with content.
- Everything looks like a pill.
- It is a component showcase, not a product.
- Generic documentation hierarchy, not social commerce.
- Empty state is a generic template.
- Typography shown as a token demo, not real UI.
- Components designed in isolation, backwards from tokens instead of from the user task.

Build/typecheck/HTTP-200/no-console-errors all passed. None of that was visual QA. That is itself a root cause (see §2.0).

---

## 2. Root causes

### 2.0 Meta root cause: no visual QA loop
- Problem: shipped a visually broken screen while every automated check passed.
- Root cause: success was defined as "compiles + 200 + no errors", never "looks correct at target viewports".
- Fix: render → screenshot → visually inspect (human or vision-capable) → identify → fix → re-render. Plus a Playwright geometry-assertion probe as a machine check. Both are mandatory before any screen is called done.

### 2.1 The single biggest technical root cause: legacy Tailwind spacing override corrupts numeric utilities
- Location: `tailwind.config.ts:31`
  - `spacing: Object.fromEntries(spacing.map(v => [v, `${v}px`]))`
  - with `spacing = [0, 4, 8, 12, 16, 20, 24, 32, 40, 48, 64]` (from `src/design-system/spacing.ts`)
- This legacy config is wired globally via `@config "../../tailwind.config.ts"` in `src/app/globals.css`.
- Effect: it replaces Tailwind's numeric spacing scale. So:
  - `h-12` → `12px` (not 48px)
  - `h-8` → `8px`
  - `h-16` → `16px`
  - `p-4` → `4px`
  - `px-4` → `4px`
  - `py-8` → `8px`
  - `gap-4` → `4px`
- Keys NOT in the old array (`10`, `11`, `14`, etc.) fall through to correct Tailwind defaults, so the collapse is inconsistent and hard to eyeball.
- This is why buttons rendered 12px tall, the nav rendered 17px tall, and spacing collapsed everywhere in `/v2` even though the markup looked reasonable.

### 2.2 Button stretching / full-width misuse
- Problem: buttons became thin full-width bars.
- Root cause: button default width was effectively `w-full`/block-level in context, and the height collapsed via §2.1. No `fit-content` default, no explicit full-width-only variant.
- Fix: default button width = `fit-content`; full-width only via an explicit variant; min interactive height 44px.

### 2.3 Action rail clipped / counters colliding
- Problem: rail icons overflowed the right edge (`right=398` on a 390px viewport), counters collided.
- Root cause: absolute positioning with magic offsets, no layout contract for floating controls, no safe-area/right-inset contract.
- Fix: action rail gets an explicit layout contract (right inset, vertical centering, min touch target, counter placement) derived from shared variables, not ad-hoc absolute values.

### 2.4 Bottom navigation collides with content
- Problem: nav overlaps content; nav itself only 17px tall.
- Root cause: nav height collapsed via §2.1; content bottom inset not derived from nav height + safe area.
- Fix: nav height and content bottom padding derive from one shared contract/variable. No magic numbers, no z-index escalation.

### 2.5 Everything is a pill
- Problem: radius distribution dominated by `14px` ×27 and `9999px` ×26.
- Root cause: radius applied per-component without a semantic radius scale tied to component role.
- Fix: semantic radius per role (control vs card vs sheet vs chip). Documented. Not everything rounded-full.

### 2.6 Generic showcase composition / no social commerce
- Problem: page reads as a token/component doc, not a product.
- Root cause: built backwards from tokens; no user task, no real screen, no real content, no content hierarchy.
- Fix: design order must be USER → USER TASK → REAL SCREEN → CONTENT HIERARCHY → LAYOUT → INTERACTION → COMPONENT → TOKEN. First real screen = Getnayi Feed at 390×844 with video, creator, caption, product context, action rail, product CTA, navigation.

### 2.7 Old-system contamination
- Problem: new work silently inherited old-system behavior.
- Root cause: new UI used bare Tailwind numeric utilities while the old `@config` spacing override was still globally active (§2.1). Easing curves were copied from the old system. Component APIs (Button variants/sizes) and layout conventions (`max-w-[520px]`, bottom-nav structure) were inherited.
- Fix: the new system must not reuse/rename/derive from the old system without explicit justification. Old system is isolated, not deleted (production depends on it), and must not leak into new work.

---

## 3. Measured evidence (live `/v2`, 390×844)

Probe: `C:\Users\venug\AppData\Local\Temp\opencode\v2measure.js`
Screenshots: `C:\Users\venug\Desktop\GETNAYI-V2-TOP.png`, `GETNAYI-V2-FULL.png`

- Text buttons rendered `h=12`.
- "Follow creator" measured `382 × 12` (ratio 31.8) — a full-width 12px-tall bar.
- Switch measured `52 × 8`.
- Tab bar nav measured only `17px` tall.
- Action-rail icon spans overflowed right edge: `right=398` on a 390px viewport.
- Radius distribution: `14px` ×27, `9999px` ×26, `20px` ×4, `10px` ×4.

Every one of these maps to a root cause in §2.

---

## 4. Old-design-system audit

Files read: `tailwind.config.ts`, `src/design-system/{index,colors,spacing,typography,theme,z,animations}.ts`.

Old token values:
- Colors: `bg #000000`, `surface #111318`, `surface2 #18191F`, `surface3 #1E1F26`, `accent #FF6A00`, `like #FE2C55`, `verified #D7D9DE`.
- Radius: `rsm 8px`, `rmd 12px`, `rlg 16px`, `full 9999px`.
- Spacing array: `[0, 4, 8, 12, 16, 20, 24, 32, 40, 48, 64]` (the source of §2.1).
- z-index: `base, overlay, chrome, header, nav, sheet, toast, critical`.
- Easings: `calm cubic-bezier(0.2,0.8,0.2,1)`, `spring cubic-bezier(0.32,0.72,0,1)`.

Reuse classification for the rejected `/v2`:
- From scratch (new values): most v2 color/type/radius tokens.
- Copied from old: easing curves.
- Inherited API/convention: Button variants `primary|secondary|ghost|destructive` and sizes `sm|md|lg`; `max-w-[520px]`; bottom-nav structure Feed/Discover/Create/Activity/Profile.
- Contaminated: bare numeric spacing utilities via the still-active old `@config` override.

Conclusion: the old system must be isolated and must not be the foundation. Production still depends on it, so it is not deleted.

---

## 5. Skill audit

### design-taste-frontend
- Used: anti-slop color/typography/shape restraint, off-black canvas, single accent, no AI purple/blue neon.
- Missed/contradicted: its header targets landing pages/portfolios/redesigns, not multi-step product UI. It gave no real product-screen composition guidance for feed/action-rail/social-commerce.

### tailwind-design-system
- Used: `@theme` token architecture, foreground pairing, single source of truth.
- Missed/contradicted: encouraged token-first building, which is the backwards process that produced the showcase. Did not catch the repo-specific `@config` spacing collision (§2.1).

### mobile-app-ui-design
- Used: cited 60/30/10, 8pt grid, thumb zone, 44px targets, peak-end emotion.
- Missed/contradicted: skipped its own Step 2 "Structure First (UX Lens)" — user task, flow, screen structure before visual primitives. This is the exact miss that produced a component showcase instead of a product screen.

Net: the skills supplied visual restraint but none of them forced the task-first, screen-first, content-first order. That order must now be a hard rule, not a skill suggestion.

---

## 6. Problem → cause → skill → location → fix

| Problem | Root cause | Skill gap | Location | Fix |
|---|---|---|---|---|
| Shipped visually broken screen | Success = compiles/200/no-errors, no visual QA | none enforced render-inspect loop | process | mandatory render→screenshot→inspect→fix + geometry probe |
| Buttons thin full-width bars | height collapse + no fit-content default | mobile-app-ui-design Step 2 skipped | `src/kit/Button.tsx` + §2.1 | default `fit-content`, explicit full-width variant, min-h 44px |
| Spacing/height collapse everywhere | legacy spacing override corrupts numeric utilities | tailwind-design-system missed collision | `tailwind.config.ts:31` | stop using bare numeric utilities under old config; migrate override carefully |
| Action rail clipped / counters collide | absolute magic offsets, no floating-control contract | no product-layout guidance | `src/kit/ActionRail.tsx` | explicit right-inset/centering/touch-target contract |
| Nav collides with content | nav height collapse + inset not derived from nav | none | `src/kit/TabBar.tsx` + layout | nav height + content bottom inset from one shared variable |
| Everything is a pill | radius not tied to component role | design-taste shape rule not applied per role | all kit | semantic radius per role, documented |
| Generic showcase, no social commerce | built backwards from tokens, no task/screen/content | all three | `src/app/v2/page.tsx` | USER→TASK→SCREEN→HIERARCHY→LAYOUT→INTERACTION→COMPONENT→TOKEN |
| Old-system contamination | old `@config` still global + inherited APIs/easings | none | globals + kit | isolate old system; no reuse without justification |

---

## 7. Corrective architecture (what changes)

1. Design order is now fixed: USER → USER TASK → REAL SCREEN → CONTENT HIERARCHY → LAYOUT → INTERACTION → COMPONENT → TOKEN. No token-first, no component-showcase-first.
2. First deliverable is one real Getnayi Feed screen at 390×844, with video, creator, caption/content, product context, action rail, product CTA, navigation, using realistic Getnayi IA (not generic placeholder copy).
3. Layout contracts before components: viewport, content area, bottom nav, safe area, floating controls, sheets. Nav height and content bottom inset derive from shared variables. No magic numbers, negative margins, z-index escalation, or absolute-positioning hacks.
4. Component contracts before code: purpose, content behavior, width behavior, height behavior, responsive behavior, touch target, overflow behavior, alignment, states, accessibility. Button default `fit-content`; full-width explicit; min interactive height 44px; text never clipped; icon never collides with text.
5. Semantic radius per component role; not everything pill.
6. The old system is isolated, not deleted, and not reused/renamed/derived from without explicit justification. New work must not consume bare Tailwind numeric spacing utilities while the old `@config` override is active.
7. Visual QA is mandatory and blocking: render → screenshot → visually inspect → identify → fix → re-render, across the viewport matrix: 320×568, 375×812, 390×844, 430×932, 768×1024, 1024×768, 1280×800, 1440×900. Verify no overlap, clipping, stretching, deformation, horizontal scroll, safe-area collision, nav collision, text collision, or CTA collision. A Playwright geometry-assertion probe runs as a machine check alongside human/vision inspection.
8. Backend is read-only for this work: no changes to Supabase, SQL, migrations, RLS, RPCs, API routes/contracts, auth backend, server actions, Bunny infra, recommendations, analytics, notifications, security, middleware/proxy behavior, env vars, deploy config, or admin backend. New frontend may only consume existing backend data.

---

## 8. Gate

Do not build the real Feed until the new task-driven design direction (§9, to be proposed) is explicitly approved. Full frontend rebuild begins only after the Feed is reviewed and accepted.
