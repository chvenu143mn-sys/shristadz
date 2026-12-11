# Prototype Look — Phase 2: The Remaining Surfaces Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Finish the prototype palette across the ~79 screens Phase 1 did not touch — every remaining raw colour and radius literal in the stylesheets and the TSX surfaces, so no screen still renders the old cold-neutral black or the banned `#E8491D` accent.

**Architecture:** Three mechanical sweeps over literals, then one verification pass. Phase 1 already rewrote `src/design-system/` (the tokens) and restyled the feed. Everything outside the feed still carries literals that resolve to the *old* palette: 160 pure-white alpha hairlines/fills, 17 `rgba(232,73,29,α)` (the banned `#E8491D` accent), 306 hardcoded radii. This plan replaces those literals with either the warm equivalents (`rgba(245,243,239,α)` for ink, `rgba(11,11,13,α)` for canvas, `rgba(255,90,61,α)` for accent) or the radius tokens, in three reviewable commits, then proves the result with a route-wide computed-style probe and the standard gate.

**Tech Stack:** CSS custom properties, generated `src/design-system/tokens.css`, Tailwind v4-config (`tailwind.config.ts`), Playwright (computed-style probe + visual suite), Node scripts run from the scratch dir.

**Spec:** `docs/superpowers/plans/2026-12-11-prototype-look-phase-1.md` (the palette decision, token table and Phase 1 findings) + `DESIGN.md` (the lock: `#0B0B0D` canvas, `#F5F3EF` ink, `#FF5A3D` accent, radius 6/10/16/9999). Phase 1 evidence: `docs/design/2026-12-11-prototype-look/README.md`.

> **STATUS: COMPLETE — 2026-12-11.** Executed inline; one commit per reviewable
> step, then one evidence commit: `4f9e48df` (Task 6, colour), `f7dd2db7`
> (Task 7, CSS radius), `a6803453` (Task 8, TSX), `e85b468a` (Task 9 tangent, the
> inline radii the TSX pass missed), `378de68c` (Task 9, evidence + README +
> DESIGN.md). Every checkbox below is ticked because it was executed, but two
> steps deviated from the text and the deviation is the better result:
>
> 1. **Task 9 Step 4 did not regenerate any baseline.** The suite was run with
>    the palette in place and passed against the *committed* baselines with zero
>    diffs, which proves those baselines already carried the new palette (Phase 1
>    had regenerated them). Running `:update` would have been a no-op at best and
>    a silent acceptance of a regression at worst.
> 2. **One defect the sweep introduced was caught and fixed.** The VIP-ready
>    badge was written as `rgba(48,164,108,0.95)` over its own 16% tint ≈ 4.2:1,
>    under AA for 10px text. `378de68c` moves it to
>    `color-mix(in srgb, var(--color-success) 55%, var(--color-ink))` (7.38:1 on
>    surface, 8.46:1 on canvas). The four-green unification is otherwise as
>    planned.
>
> Measured outcome: 221 colour substitutions / 22 stylesheets, 322 CSS radius /
> 21 stylesheets, 42 inline radii / 23 TSX + 2 TS files. Gate green:
> `typecheck`, `lint`, `verify:css`, `verify:illustrations`, `verify:tokens`,
> `verify:crons`, `npm test`, `npm run test:visual` (18 passed / 14 skipped / 0
> failed), `npm run build` (71/71 pages).

## Global Constraints

- **Tokens only.** No raw hex in a CSS colour declaration (`npm run verify:tokens` check 5), no `rgba()`/hex as a *custom-property value* (check 2), no raw colour inside a TSX `style={{ }}` or `fill=`/`stroke=` (check 4). `rgba()` in an ordinary CSS declaration is allowed by the gate but is exactly what this plan removes.
- **`tokens.css` is generated** by `scripts/gen-tokens.mjs`. Never hand-edit it; if `spacing.ts`/`colors.ts` change, run `npm run design:tokens`.
- **Byte-preserving CSS edits.** `core.autocrlf=false`; `auth.css`, `settings.css`, `shell.css` contain literal CRLF. Read and write as UTF-8 text and only alter the intended value — never reflow, reindent, or re-encode a file.
- **Do not touch transactional email HTML.** `src/lib/email.ts`, `src/lib/subscription-alerts.ts`, `src/lib/supabase/actions.ts`, `src/app/api/feedback/route.ts`, `src/app/api/brand/application/route.ts` keep their hardcoded dark palette: mail clients render those, not the app stylesheet, and coral on white is ~2.9:1. Their `rgba(255,255,255,…)`/`#111318` are **excluded** from every sweep in this plan.
- **Shadows stay black.** `box-shadow`, `text-shadow`, `filter: drop-shadow()` keep `rgba(0,0,0,α)`. A warm-tinted shadow reads muddy. Only *paint* (background, border, gradient stops, scrims) moves to `rgba(11,11,13,α)`.
- **Never change a class name.** `CreatorBlock.test.tsx`, `ProductDock.test.tsx`, `VideoSlide.memo.test.tsx`, `FeedTopBar.test.tsx`, `Button.test.tsx`, `Card.test.tsx` pin class strings and test ids. Radius/colour changes must keep the class names identical.
- **Leave micro-radii and circles alone:** `1px`, `2px`, `3px` (chart bars, progress, underline offsets), `50%` (avatars/dots), `inherit`, and every `calc(...)` value. They are not on the card/control scale and converting them breaks their intent.
- **`SHRISTY` stays untouched.** All work happens in `C:\Users\venug\dev\getnayi-restyle` (branch `design/prototype-look`). No push, no PR, no deploy.
- Scratch scripts live in `C:\Users\venug\AppData\Local\Temp\opencode\` — never add a one-off sweep script to the repo.

## Review Focus

Failure modes a person using the app would hit, most likely first:

1. **A pill becomes a rectangle.** The radius sweep matches numbers inside `border-radius` values; if it mangles a `999px` inside a comma list or a `var()` fallback, a chip/avatar loses its pill shape. Pinned by: the Task 7 post-sweep assertion that every remaining literal is in `{1,2,3}px | 50% | inherit | calc(...)` and the Task 9 radius histogram.
2. **A hairline disappears.** Warming `rgba(255,255,255,.08)` → `rgba(245,243,239,.08)` is a same-alpha swap; if an alpha is dropped in the rewrite, borders vanish on the black canvas. Pinned by: Task 6 assertion that the count of `rgba(245,243,239,` in each file equals the pre-sweep count of `rgba(255,255,255,`.
3. **Light text lands on coral.** `text-ink`/`text-white` on `bg-accent-cta` is 2.79:1 and fails AA. Pinned by: Task 8's assertion that no TSX file pairs an accent fill with `text-white` or `text-ink`, plus the Task 9 contrast probe on `/dashboard`-class surfaces where reachable.
4. **A `calc()` radius breaks.** `border-radius: calc(var(--pd-radius-lg) - 4px)` must survive untouched. Pinned by: Task 7's explicit "no `4px` inside `calc()` was rewritten" check.
5. **An excluded email template gets swept.** Pinned by: Task 6/8's per-file exclusion assertion — the five email files must have an unchanged git diff.

---

### Task 6: Warm the colour literals (CSS)

Every remaining non-feed stylesheet still paints pure white hairlines and the **old** accent. Phase 1 converted token *variables*; it did not convert literals baked straight into `rgba()`. This task does.

**Files:**
- Modify: every tracked `src/**/*.css` **except** `src/design-system/*` — 21 files carry hits:
  `src/app/globals.css`, `src/features/{ui(53), auth(32), video(19), upload(8), search(7), native(5), hashtags(5), operate(4), trending(3), category(3), static(3), shell(3), product(2), profile(2), workspace(1), brand(1), discover(1), legal(1), settings(1), creator(1)}.css`
- Test: static counts (steps 3) + `npm run verify:css` + `npm run verify:tokens`

**Interfaces:**
- Consumes: the palette locks from Phase 1 (`--color-ink` `#F5F3EF`, `--color-bg` `#0B0B0D`, `--color-accent` `#FF5A3D`, `--color-surface` `#17171B`, `--color-success` `#30A46C`).
- Produces: stylesheets whose only remaining `rgba()` uses are warm-ink, warm-canvas, accent, error, success, `50%`-free circles and shadows. Task 9's probe depends on "zero computed `rgb(255, 255, 255)`".

- [x] **Step 1: Capture the rendering baseline before touching anything**

Create `C:\Users\venug\AppData\Local\Temp\opencode\probe-look.mjs`:

```js
import { createRequire } from "node:module";
import { writeFileSync } from "node:fs";
const require = createRequire("C:/Users/venug/dev/getnayi-restyle/package.json");
const { chromium } = require("playwright");

const ROUTES = ["/about","/categories","/contact","/deals","/discover","/help","/login","/pricing","/privacy","/search","/signup","/trending"];
const BASE = process.argv[2] || "http://127.0.0.1:3000";
const OUT = process.argv[3] || "look.json";

const browser = await chromium.launch();
const report = {};

for (const route of ROUTES) {
  for (const vp of [{ w: 390, h: 844 }, { w: 1440, h: 900 }]) {
    const page = await browser.newPage({ viewport: { width: vp.w, height: vp.h } });
    await page.addInitScript(() => {
      localStorage.setItem("getnayi-consent:ANALYTICS", JSON.stringify({ state: "declined", policyVersion: "2.1" }));
      localStorage.setItem("getnayi-consent:OPTIONAL_TRACKING", JSON.stringify({ state: "declined", policyVersion: "2.1" }));
      sessionStorage.setItem("getnayi:splash-shown", "1");
    });
    const res = await page.goto(BASE + route, { waitUntil: "networkidle", timeout: 30000 });
    await page.waitForTimeout(400);

    const data = await page.evaluate(() => {
      const white = [];
      const radius = {};
      for (const el of document.querySelectorAll("*")) {
        const s = getComputedStyle(el);
        const watch = [s.color, s.backgroundColor, s.borderTopColor, s.borderRightColor, s.borderBottomColor, s.borderLeftColor, s.outlineColor, s.fill, s.stroke, s.boxShadow];
        if (watch.some((v) => v && /rgba?\(255,\s*255,\s*255/.test(v))) {
          white.push(`${el.tagName.toLowerCase()}.${(el.className && el.className.baseVal === undefined ? el.className : "").toString().split(" ").filter(Boolean)[0] || "-"}`);
        }
        for (const corner of [s.borderTopLeftRadius, s.borderTopRightRadius, s.borderBottomLeftRadius, s.borderBottomRightRadius]) {
          const k = corner.split(" ")[0];
          radius[k] = (radius[k] || 0) + 1;
        }
      }
      return { white: white.length, whiteSample: [...new Set(white)].slice(0, 6), radius };
    });

    report[`${route}@${vp.w}`] = { status: res ? res.status() : 0, ...data };
    await page.close();
  }
}
await browser.close();
writeFileSync(OUT, JSON.stringify(report, null, 2));
const totalWhite = Object.values(report).reduce((a, r) => a + r.white, 0);
console.log("routes:", Object.keys(report).length, "pure-white elements:", totalWhite);
console.log("radius:", JSON.stringify(Object.entries(report).reduce((a, r) => { for (const [k, v] of Object.entries(r.radius)) a[k] = (a[k] || 0) + v; return a; }, {})));
```

Run:
```powershell
cd "C:\Users\venug\dev\getnayi-restyle"
npm run dev
# in a second shell:
node "C:\Users\venug\AppData\Local\Temp\opencode\probe-look.mjs" http://127.0.0.1:3000 look-before.json
```
Expected: 24 route/viewport entries; `pure-white elements` in the hundreds; a radius histogram dominated by `12px` and `999px`. Save the printed numbers — they are the "before" column for Task 9.

- [x] **Step 2: Write and run the colour sweep**

Create `C:\Users\venug\AppData\Local\Temp\opencode\sweep-colour.mjs`:

```js
import { readFileSync, writeFileSync } from "node:fs";
import { execFileSync } from "node:child_process";

const files = execFileSync("git", ["ls-files", "--", "src/**/*.css", "src/*.css"], { encoding: "utf8" })
  .split("\n").map((s) => s.trim()).filter(Boolean)
  .filter((f) => !f.startsWith("src/design-system/"));

const WHITE = /rgba\(\s*255\s*,\s*255\s*,\s*255\s*,\s*([0-9.]+)\s*\)/g;
const OLD_ACCENT = /rgba\(\s*232\s*,\s*73\s*,\s*29\s*,\s*([0-9.]+)\s*\)/g;
const OLD_SURFACE = /rgba\(\s*17\s*,\s*19\s*,\s*24\s*,\s*([0-9.]+)\s*\)/g;
const BLACK = /rgba\(\s*0\s*,\s*0\s*,\s*0\s*,\s*([0-9.]+)\s*\)/g;
const GREEN_A = /rgba\(\s*63\s*,\s*174\s*,\s*118\s*,/g;
const GREEN_B = /rgba\(\s*74\s*,\s*222\s*,\s*128\s*,/g;
const SHADOW = /((?:box-shadow|text-shadow|filter|-webkit-filter|backdrop-filter)\s*:)([^;}]*)/gi;

const tally = { white: 0, accent: 0, surface: 0, black: 0, green: 0 };
const perFile = [];
const encode = (v, a) => v + a + ")";

for (const f of files) {
  const src = readFileSync(f, "utf8");
  let out = src;

  // mask shadow/filter values so their black stays black
  const kept = [];
  out = out.replace(SHADOW, (m, prop, val) => prop +
    val.replace(BLACK, (mm) => { kept.push(mm); return `\u0000${kept.length - 1}\u0000`; }));

  const before = { white: (out.match(WHITE) || []).length, accent: (out.match(OLD_ACCENT) || []).length, surface: (out.match(OLD_SURFACE) || []).length, black: (out.match(BLACK) || []).length, green: (out.match(GREEN_A) || []).length + (out.match(GREEN_B) || []).length };

  out = out
    .replace(WHITE, (_, a) => encode("rgba(245,243,239,", a))
    .replace(OLD_ACCENT, (_, a) => encode("rgba(255,90,61,", a))
    .replace(OLD_SURFACE, (_, a) => encode("rgba(23,23,27,", a))
    .replace(BLACK, (_, a) => encode("rgba(11,11,13,", a))
    .replace(GREEN_A, "rgba(48,164,108,")
    .replace(GREEN_B, "rgba(48,164,108,");

  out = out.replace(/\u0000(\d+)\u0000/g, (_, i) => kept[+i]);

  if (out !== src) {
    writeFileSync(f, out);
    for (const k of Object.keys(tally)) tally[k] += before[k];
    perFile.push(`${f} white:${before.white} accent:${before.accent} surface:${before.surface} black:${before.black} green:${before.green}`);
  }
}
console.log(JSON.stringify(tally));
console.log(perFile.join("\n"));
```

Run it, then **assert the totals**: `white` should total 159 (the 160th pure-white is the TSX icon handled in Task 8), `accent` 17, `surface` 1, `green` 3.

- [x] **Step 3: Assert nothing was missed and nothing excluded was touched**

```powershell
cd "C:\Users\venug\dev\getnayi-restyle"
"--- remaining pure white (expect 0) ---"
(Get-ChildItem -Recurse -Include *.css -Path src | Where-Object { $_.FullName -notmatch "design-system" } | Select-String -Pattern "rgba\(\s*255,\s*255,\s*255" -AllMatches).Matches.Count
"--- remaining old accent (expect 0) ---"
(Get-ChildItem -Recurse -Include *.css -Path src | Select-String -Pattern "232,\s*73,\s*29" -AllMatches).Matches.Count
"--- remaining black (expect only shadow/filter lines) ---"
Get-ChildItem -Recurse -Include *.css -Path src | Select-String -Pattern "rgba\(\s*0,\s*0,\s*0" | ForEach-Object { "$($_.Path.Replace('C:\Users\venug\dev\getnayi-restyle\','')):$($_.LineNumber): $($_.Line.Trim())" }
"--- email files must be untouched (expect empty) ---"
git status --porcelain -- src/lib/email.ts src/lib/subscription-alerts.ts src/lib/supabase/actions.ts src/app/api/feedback/route.ts src/app/api/brand/application/route.ts
"--- ink count must equal former white count ---"
(Get-ChildItem -Recurse -Include *.css -Path src | Where-Object { $_.FullName -notmatch "design-system" } | Select-String -Pattern "rgba\(\s*245,\s*243,\s*239" -AllMatches).Matches.Count
```
The ink count must be the old white count (159) **plus** the 11 that already existed = 170. Any black remaining must be on a line containing `shadow` or `filter`; convert anything else by hand (minified lines that mix a scrim and a shadow on one line are the only way this happens).

- [x] **Step 4: Update the one contrast comment whose numbers changed**

`src/features/search/search.css:206-208` documents a measured composite tied to the old accent. Recompute and replace the comment (values derived from `#FF5A3D` at 28% over `#17171B`):

```css
/* Matched terms are the text the user is scanning for: var(--color-accent-cta) on the 28%
   vermillion tint over --sr-surface composites to rgb(88,42,37) = 3.94:1.
   Keep the tint as the affordance; put the text back on the ink ramp (10.69:1). */
```

- [x] **Step 5: Run the structural gates**

```powershell
npm run verify:css
npm run verify:tokens
```
Expected: `verify:css` reports 27 sheets clean; `verify:tokens` reports 23 stylesheets / 27 SVGs / 377 TSX and no failures.

- [x] **Step 6: Commit**

```powershell
git add -A src
git commit -m "design: warm the remaining colour literals onto the prototype palette"
```

---

### Task 7: Radius literals onto the token scale (CSS)

`rmd` moved from 12px to 10px in Phase 1 but ~306 literal radii never followed, so most screens still draw 12px cards and 16px buttons. This task moves them onto `--radius-rsm/rmd/rlg/full`.

**Files:**
- Modify: every tracked `src/**/*.css` except `src/design-system/*` (21 feature sheets + `src/app/globals.css` + `src/app/(main)/creator/workspace/workspace.css`)
- Test: the histogram assertion in Step 3 + `npm run verify:css`

**Interfaces:**
- Consumes: `--radius-rsm` 6px / `--radius-rmd` 10px / `--radius-rlg` 16px / `--radius-full` 9999px from `src/design-system/tokens.css`.
- Produces: no `border-radius` or `--*-radius` declaration carrying a `4|6|8|10|12|16|18|28|999` px literal. Task 9's radius histogram depends on it.

- [x] **Step 1: Record the pre-sweep histogram**

```powershell
cd "C:\Users\venug\dev\getnayi-restyle"
$css = Get-ChildItem -Recurse -Include *.css -Path src | Where-Object { $_.FullName -notmatch "design-system" }
$css | Select-String -Pattern "radius\s*:\s*[^;]*" -AllMatches | ForEach-Object { $_.Matches } |
  ForEach-Object { [regex]::Matches($_.Value, "(\d+)px") } |
  ForEach-Object { $_.Groups[1].Value } | Group-Object |
  Sort-Object { [int]$_.Name } | ForEach-Object { "$($_.Name)px x$($_.Count)" }
```
Expected (Phase 1 measurement): `1px x2, 2px x7, 3px x1, 4px x5, 6px x8, 8px x32, 10px x3, 12px x76, 16px x20, 18px x1, 28px x1, 999px x161`.

- [x] **Step 2: Write and run the radius sweep**

Create `C:\Users\venug\AppData\Local\Temp\opencode\sweep-radius.mjs`:

```js
import { readFileSync, writeFileSync } from "node:fs";
import { execFileSync } from "node:child_process";

const files = execFileSync("git", ["ls-files", "--", "src/**/*.css", "src/*.css"], { encoding: "utf8" })
  .split("\n").map((s) => s.trim()).filter(Boolean)
  .filter((f) => !f.startsWith("src/design-system/"));

const MAP = {
  4: "var(--radius-rsm)", 6: "var(--radius-rsm)", 8: "var(--radius-rsm)",
  10: "var(--radius-rmd)", 12: "var(--radius-rmd)",
  16: "var(--radius-rlg)", 18: "var(--radius-rlg)", 28: "var(--radius-rlg)",
  999: "var(--radius-full)",
};
// property is `border-radius`, any `border-*-radius`, or a `--*-radius*` custom property
const PROP = /(^|[;{])\s*((?:border-)?(?:top|bottom)-(?:left|right)-radius|border-radius|--[a-z0-9-]*radius[a-z0-9-]*)\s*:/gi;

const counts = {};
let changedFiles = 0;

for (const f of files) {
  const src = readFileSync(f, "utf8");
  const out = src.replace(PROP, (whole) => whole); // no-op; PROP is used per-declaration below
  let result = src;
  // Walk declarations with a simple scanner: find PROP, then read its value up to `;` or `}`.
  let cursor = 0;
  const edits = [];
  PROP.lastIndex = 0;
  let m;
  while ((m = PROP.exec(src)) !== null) {
    const valueStart = m.index + m[0].length;
    let end = valueStart;
    while (end < src.length && src[end] !== ";" && src[end] !== "}") end++;
    const value = src.slice(valueStart, end);
    if (/calc\(/i.test(value)) continue;               // never touch calc()
    if (!/\d+px/.test(value)) continue;
    const guarded = [];
    const masked = value.replace(/var\([^)]*\)|calc\([^)]*\)/gi, (g) => {
      guarded.push(g); return `\u0000${guarded.length - 1}\u0000`;
    });
    const next = masked.replace(/(\d+)px/g, (mm, n) => {
      const token = MAP[Number(n)];
      if (!token) return mm;                            // 1/2/3px and friends stay
      counts[n] = (counts[n] || 0) + 1;
      return token;
    }).replace(/\u0000(\d+)\u0000/g, (_, i) => guarded[+i]);
    if (next !== value) edits.push([valueStart, end, next]);
  }
  for (let i = edits.length - 1; i >= 0; i--) {
    const [s, e, v] = edits[i];
    result = result.slice(0, s) + v + result.slice(e);
  }
  if (result !== src) { writeFileSync(f, result); changedFiles++; }
  void out;
}
console.log("files changed:", changedFiles, "replacements:", JSON.stringify(counts));
```

Run it. Expected totals near `{4:5, 6:8, 8:32, 10:3, 12:76, 16:20, 18:1, 28:1, 999:161}`.

- [x] **Step 3: Assert the result**

```powershell
cd "C:\Users\venug\dev\getnayi-restyle"
"--- radius px literals left (expect only 1px/2px/3px) ---"
$css = Get-ChildItem -Recurse -Include *.css -Path src | Where-Object { $_.FullName -notmatch "design-system" }
$css | Select-String -Pattern "radius\s*:\s*[^;]*" -AllMatches | ForEach-Object { $_.Matches } |
  ForEach-Object { [regex]::Matches($_.Value, "(\d+)px") } |
  ForEach-Object { $_.Groups[1].Value } | Group-Object | Sort-Object { [int]$_.Name } |
  ForEach-Object { "$($_.Name)px x$($_.Count)" }
"--- calc() radius values intact (expect 2) ---"
($css | Select-String -Pattern "radius\s*:\s*calc\(" -AllMatches).Matches.Count
"--- 50% circles intact (expect 66) ---"
($css | Select-String -Pattern "radius\s*:\s*50%" -AllMatches).Matches.Count
```
The first histogram must show **only** `1px`, `2px`, `3px`. If any `999px`, `12px` etc. remains, it was inside a `var()`/`calc()` mask or a shorthand the scanner skipped — find it with the same `radius:` grep and fix it by hand.

- [x] **Step 4: Run the structural gate and commit**

```powershell
npm run verify:css
npm run verify:tokens
git add -A src
git commit -m "design: move the remaining radius literals onto the radius tokens"
```

---

### Task 8: The TSX surfaces (contrast, radius, warm overlays)

Twelve Tailwind class strings in TSX still bypass the tokens — including **five filled accents that put light ink on coral (2.79:1, fails AA)**. Phase 1 fixed 31 such declarations in CSS but never scanned TSX, so these survived.

**Files:**
- Modify:
  - `src/app/(main)/brand/(gated)/dashboard/BrandDashboardClient.tsx` (`:168` `rounded-[8px]`, `:204` `text-white` on `bg-accent-cta`)
  - `src/app/(main)/brand/(gated)/deals/[id]/analytics/PerDealAnalytics.tsx` (`:96` `rounded-[8px]`, `:114` `text-white` on `C.accentCta`)
  - `src/app/(main)/creator/workspace/WorkspaceAnalytics.tsx` (`:822` `rounded-[8px]`, `:1053` `text-white`, `:1428` `text-white` on `C.accentCta`)
  - `src/app/(main)/pricing/page.tsx` (`:111` `rounded-xl` card, `:176`/`:184` `rounded-lg` CTAs)
  - `src/components/ReportButton.tsx` (`:38` `rounded-lg`, `hover:bg-white/5`)
  - `src/components/ReportSheet.tsx` (`:179`, `:216` `hover:bg-white/5`)
  - `src/components/pwa/InstallPrompt.tsx` (`:162` `bg-black/60`), `src/components/pwa/PushPrompt.tsx` (`:134` `bg-black/60`)
  - `src/components/pwa/StuckUserDetector.tsx` (`:135` `rounded-2xl`, `:157` `rounded-xl`, `:164` `text-ink` on `bg-accent-cta`)
  - `src/features/legal/PolicyUpdateManager.tsx` (`:210` `bg-black/70`)
  - `src/features/search/SearchNext.tsx` (`:681` icon `color="rgba(255,255,255,.56)"`)
  - `src/features/analytics/VideoAnalyticsV2.tsx` (`:62` `rounded-[10px]`, `:197` `rounded-lg`)
- Test: `npm run typecheck`, `npm run lint`, the Step 2 assertions

**Interfaces:**
- Consumes: Tailwind theme keys `ink`, `ink-2..4`, `bg`, `surface*`, `accent-ink`, `accent-cta`, `line`, `scrim`, and `borderRadius: radius` (`rounded-rsm|rmd|rlg|full`).
- Produces: no TSX string pairing an accent fill with `text-white`/`text-ink`; no `bg-white/*` on a dark surface; no default-Tailwind radius class.

- [x] **Step 1: Apply the twelve edits**

Exact substitutions — `oldString` → `newString`:

| File:line | Old | New |
|---|---|---|
| BrandDashboardClient.tsx:168 | `rounded-[8px] px-3 py-1.5` | `rounded-rmd px-3 py-1.5` |
| BrandDashboardClient.tsx:204 | `font-semibold text-white` | `font-semibold text-accent-ink` |
| PerDealAnalytics.tsx:96 | `rounded-[8px] px-3 py-1.5` | `rounded-rmd px-3 py-1.5` |
| PerDealAnalytics.tsx:114 | `font-semibold text-white` | `font-semibold text-accent-ink` |
| WorkspaceAnalytics.tsx:822 | `rounded-[8px] font-semibold` | `rounded-rmd font-semibold` |
| WorkspaceAnalytics.tsx:1053 | `text-label font-semibold text-white` | `text-label font-semibold text-accent-ink` |
| WorkspaceAnalytics.tsx:1428 | `text-label font-semibold text-white` | `text-label font-semibold text-accent-ink` |
| pricing/page.tsx:111 | `bg-surface rounded-xl p-6` | `bg-surface rounded-rlg p-6` |
| pricing/page.tsx:176 | `py-2 rounded-lg font-medium` | `py-2 rounded-rmd font-medium` |
| pricing/page.tsx:184 | `gap-2 w-full py-2 rounded-lg font-medium` | `gap-2 w-full py-2 rounded-rmd font-medium` |
| ReportButton.tsx:38 | `rounded-lg text-sm font-medium text-ink-2 hover:bg-white/5` | `rounded-rmd text-sm font-medium text-ink-2 hover:bg-ink/5` |
| ReportSheet.tsx:179 | `rounded-full hover:bg-white/5` | `rounded-full hover:bg-ink/5` |
| ReportSheet.tsx:216 | `"hover:bg-white/5"` | `"hover:bg-ink/5"` |
| InstallPrompt.tsx:162 | `z-sheet bg-black/60` | `z-sheet bg-bg/60` |
| PushPrompt.tsx:134 | `z-sheet bg-black/60` | `z-sheet bg-bg/60` |
| PolicyUpdateManager.tsx:210 | `inset-0 bg-black/70` | `inset-0 bg-bg/70` |
| StuckUserDetector.tsx:135 | `rounded-2xl border` | `rounded-rlg border` |
| StuckUserDetector.tsx:157 | `rounded-xl border border-line` | `rounded-rmd border border-line` |
| StuckUserDetector.tsx:164 | `rounded-xl bg-accent-cta px-3 py-2 text-label font-semibold text-ink` | `rounded-rmd bg-accent-cta px-3 py-2 text-label font-semibold text-accent-ink` |
| PolicyUpdateManager.tsx | — | (covered above) |
| SearchNext.tsx:681 | `color="rgba(255,255,255,.56)"` | `color="rgba(245,243,239,.56)"` |
| VideoAnalyticsV2.tsx:62 | `w-14 rounded-[10px] border` | `w-14 rounded-rmd border` |
| VideoAnalyticsV2.tsx:197 | `w-9 rounded-lg border` | `w-9 rounded-rmd border` |

`text-ink` → `text-accent-ink` on line 164 is the fifth AA failure: `#F5F3EF` on `#FF5A3D` is 2.79:1; `#0B0B0D` on `#FF5A3D` is 6.35:1.

- [x] **Step 2: Assert no accent fill carries light text, and no default radius class survives**

```powershell
cd "C:\Users\venug\dev\getnayi-restyle"
"--- accent fill paired with text-white/text-ink (expect none) ---"
Get-ChildItem -Recurse -Include *.tsx -Path src |
  Select-String -Pattern "bg-accent(-cta)?\b.*text-(white|ink)\b" |
  ForEach-Object { "$($_.Path):$($_.LineNumber)" }
"--- C.accentCta paired with text-white/text-ink (expect none) ---"
Get-ChildItem -Recurse -Include *.tsx -Path src |
  Select-String -Pattern "text-(white|ink)\b.*C\.accent" |
  ForEach-Object { "$($_.Path):$($_.LineNumber)" }
"--- default tailwind radii / raw white overlays (expect none) ---"
Get-ChildItem -Recurse -Include *.tsx -Path src |
  Select-String -Pattern "rounded-(lg|xl|2xl|3xl|sm|md)\b|bg-white/|text-white\b|bg-black/" |
  ForEach-Object { "$($_.Path.Replace('C:\Users\venug\dev\getnayi-restyle\','')):$($_.LineNumber): $($_.Line.Trim())" }
```
The last command must print nothing. (If it flags a `text-white` on a *non-accent* dark surface such as a photo overlay, keep it — revisit only if the line shows an accent fill.)

- [x] **Step 3: Typecheck, lint, verify:css, commit**

```powershell
npm run typecheck
npm run lint
npm run verify:css
git add -A src
git commit -m "design: move the last TSX surfaces onto the palette (fixes 5 light-on-coral CTAs)"
```

---

### Task 9: Prove it, refresh the baselines, record it

The sweeps are mechanical; this task is the evidence. It runs the same probe as Task 6 against the swept tree, runs the full gate, regenerates the six auth baselines the palette change legitimately moves, and writes the before/after tables into the design record.

**Files:**
- Modify: `docs/design/2026-12-11-prototype-look/README.md` (append a Phase 2 section), `DESIGN.md` (replace the "not yet swept" note with the finished statement)
- Regenerate: `visual/auth-pages.visual.spec.ts-snapshots/*` (6 PNGs)
- Create: `docs/design/2026-12-11-prototype-look/after2-390.png`, `after2-1440.png` (screenshots of a swept public route, e.g. `/pricing` and `/discover`)
- Test: `probe-look.mjs`, full gate, `npm run test:visual`

**Interfaces:**
- Consumes: `look-before.json` from Task 6 Step 1 and the identical probe script.
- Produces: a published "after" measurement, green gate, refreshed baselines, and the written record.

- [x] **Step 1: Re-run the probe and compare**

```powershell
cd "C:\Users\venug\dev\getnayi-restyle"
# dev server must be running on :3000 (restart it so it picks up the swept CSS)
node "C:\Users\venug\AppData\Local\Temp\opencode\probe-look.mjs" http://127.0.0.1:3000 look-after.json
```
Expected: `pure-white elements: 0` across all 24 entries, and a radius histogram containing only `0px`, `6px`, `10px`, `16px`, `9999px`, `50%`. Any residual pure white names a selector — fix it by hand (it is either an inline SVG fill, a browser default, or a literal the sweeps missed).

- [x] **Step 2: Capture the two after-screenshots and analyse them**

Reuse the Phase 1 screenshot helper (saved at `C:\Users\venug\AppData\Local\Temp\opencode\` from Phase 1) or the probe's browser: screenshot `/pricing` at 390×844 and `/discover` at 1440×900 into `docs/design/2026-12-11-prototype-look/after2-390.png` / `after2-1440.png`. Then, because this model cannot view images, verify them **programmatically** with `sharp`: decode, compute the dominant-hue histogram, and confirm the canvas is `#0B0B0D`, the largest non-canvas cluster is in the warm-neutral band (surface `#17171B`) and the accent cluster is red-orange `#FF5A3D` with **no** cluster near `#111318` or `#E8491D`. Record the histogram in the README. State in the final report that the PNGs were verified by histogram analysis, not by eye.

- [x] **Step 3: Run the full gate**

```powershell
cd "C:\Users\venug\dev\getnayi-restyle"
npm run typecheck
npm run lint
npm run verify:css
npm run verify:illustrations
npm run verify:tokens
npm run verify:crons
npm test
npm run test:visual
```
Expected: `typecheck` clean; `lint` 0 errors / 74 pre-existing warnings; `verify:css` 27 sheets; `verify:illustrations` ~1285 files; `verify:tokens` clean; `verify:crons` clean; `npm test` 213/214 files (the sole failure is the known 5000 ms load-timeout flake in `src/lib/db/migrations.test.ts` — confirm it passes standalone before calling it green); `test:visual` shows **6 auth diffs** (the legitimate palette/radius move) and 12/12 layout contract pass.

If `test:visual` fails on layout contract with timeouts on a cold cache, rerun with `--workers=1 --timeout=180000` (Phase 1 did).

- [x] **Step 4: Regenerate the auth baselines**

```powershell
npm run test:visual:update
```
Then **inspect every changed PNG by size and histogram** (the model cannot see them): the six changed files must differ from their predecessors only in colour/radius — same dimensions, same pixel-count class, hue histogram moved from cold `#111318`/`#FF6A00` bands to warm `#17171B`/`#FF5A3D`. `visual-login-mfa-1-*` stays stale on purpose (no production auth user). Commit the PNGs in the same commit as the code.

- [x] **Step 5: Record the result**

Append to `docs/design/2026-12-11-prototype-look/README.md`:

```markdown
## Phase 2 — remaining surfaces (2026-12-11)

| Measure | Before | After |
|---|---|---|
| computed `rgb(255,255,255)` elements (13 routes × 2 viewports) | <n> | 0 |
| `rgba(255,255,255,*)` literals in CSS | 159 | 0 |
| `rgba(232,73,29,*)` (banned #E8491D accent) | 17 | 0 |
| radius literals 4–28px + 999px in CSS | 306 | 0 |
| TSX light-ink-on-coral CTAs | 5 | 0 |
| radius histogram (computed) | 12px/999px dominant | {0,6,10,16,9999} |

Not swept, by design: `1px`/`2px`/`3px` micro-radii, `50%` circles, `calc()` radii,
shadow blacks, transactional-email HTML, and the lighter `rgba(110,231,183,.95)`
success-text highlight (no token exists for a light green on dark).
```

In `DESIGN.md`, replace the Phase 1 note about `--*-radius: 12px` still mirroring the old `rmd` with: "All radii resolve to `--radius-rsm/rmd/rlg/full`; the token scale is the only source."

- [x] **Step 6: Commit the evidence**

```powershell
git add -A docs DESIGN.md visual
git commit -m "docs: record the Phase 2 sweep and refresh the auth baselines"
```

---

## Self-Review

**1. Spec coverage**

| Spec requirement | Task |
|---|---|
| Prototype palette everywhere, not just the feed | 6 (colour literals), 8 (TSX) |
| Accent `#FF5A3D` replaces the banned `#E8491D` | 6 (17 sites), 8 (5 contrast sites) |
| Radius scale 6/10/16/9999 is the only scale | 7 |
| No raw colour/radius literals on any screen | 6, 7, 8 — all asserted |
| Keep production behaviour and class names | Global constraint + no component logic touched |
| Prove it without a human eye | 9 (probe + histogram) |
| Do not disturb `SHRISTY` | Global constraint; all edits in the worktree |

**2. Placeholder scan:** `<n>` in the README template is deliberate (the number is measured in Step 1); every script and substitution is literal. No "add tests" or "similar to Task N".

**3. Type consistency:** token names used in the plan (`--radius-rsm/rmd/rlg/full`, `rgba(245,243,239,…)`, `rgba(11,11,13,…)`, `rgba(255,90,61,…)`, `text-accent-ink`, `bg-ink/5`, `bg-bg/60`, `rounded-rmd/rlg`) all exist in `src/design-system/tokens.css` and `tailwind.config.ts` as read on 2026-12-11.

**4. Review Focus:** each of the five failure modes has a pinning assertion in the task that can cause it — pump: 1→Task 7 Step 3, 2→Task 6 Step 3, 3→Task 8 Step 2, 4→Task 7 Step 3, 5→Task 6 Step 3 and 8 Step 2.
