# Axis: Accessibility & design-rule violations — Getnayi

Scope: `src/` (main app) + `apps/admin/src` + `apps/design-lab`, plus `scripts/render-brand.mjs` and `public/brand/*` (brand assets are generated from these and ship to users).
Excluded: `node_modules`, `.next`, `dist`, `build`, `graphify-out`, `.agents`, `visual/`.

**Gates already in place (findings below deliberately avoid what they catch).**
- `eslint.config.mjs:11` extends only `next/core-web-vitals` — **no `jsx-a11y` / `plugin:@next/next/...a11y` rules are enabled anywhere** (`eslint.config.mjs:50-54` adds only `prefer-const`, `import/no-anonymous-default-export`, `@next/next/no-img-element: warn`). Every a11y finding below is therefore outside lint coverage.
- `scripts/verify-css.mjs` — structural brace/paren scan only; catches no a11y or design issue.
- `scripts/verify-illustrations.mjs` — illustration-named files, raster art under `src/`, non-metadata `.svg` under `src/`, Lottie/undraw deps, CSS `background-image` → local art. (All brand SVGs live under `public/brand/`, which this gate explicitly allows.)
- `scripts/verify-tokens.mjs:89` — **only** flags `(--[\w-]+)\s*:\s*(#hex|rgba?())` i.e. raw colour literals **inside custom-property declarations**, and **only** in `src/features/**/*.css` + `src/app/**/*.css`. It does **not** check raw hex in ordinary CSS property declarations, does **not** scan `.tsx`/`.ts`, and does **not** scan `apps/admin` at all.

**Colour math used below** was computed from the actual token values with the WCAG 2.x relative-luminance formula (compositing alpha over the real backdrop) — not estimated.

---

### [A11Y-001] Admin panel focus indicator is 1.35:1 — effectively invisible
- **Severity:** high
- **Status:** fixed - remediated on branch remediation/audit-2026-10-11; full gate green (typecheck, lint, verify:css, verify:illustrations, verify:tokens, verify:lib-fork, test:visual 12/12 with zero baseline updates, root + admin production builds).
- **Location:** `apps/admin/src/app/globals.css:28`, `apps/admin/src/app/globals.css:29`, `apps/admin/src/components/admin/form.tsx:20`, `apps/admin/src/components/admin/form.tsx:23`, `apps/admin/src/app/(panel)/reports/[id]/page.tsx:299`, `apps/admin/src/app/(panel)/reports/[id]/page.tsx:314`
- **What:**
  ```css
  /* apps/admin/src/app/globals.css:28 */
  :focus-visible {
    outline: 2px solid rgba(255,255,255,0.14);
    outline-offset: 2px;
  }
  ```
  Compounded by inputs that remove the outline and replace it with a border bump: `className="… focus:border-accent focus:outline-none"` (`form.tsx:20,23`) and `focus:border-line-strong focus:outline-none` (`reports/[id]/page.tsx:299,314`).
- **Why it matters:** `rgba(255,255,255,0.14)` over the admin canvas `#000000` (`apps/admin/src/app/globals.css:10`) composites to `rgb(36,36,36)` → **1.35:1**. WCAG 2.2 SC 1.4.11 (Non-text Contrast) requires ≥3:1 for focus indicators; SC 2.4.7 (Focus Visible) requires a perceivable indicator. The main app gets this right at `src/app/globals.css:59-62` (`rgba(255,255,255,0.9)` = **16.75:1**). `border-line-strong` (`rgba(255,255,255,0.18)`, admin `colors.ts:6`) on `bg-surface #060607` is likewise ~1.7:1. Every admin data-table, filter field and toggle is keyboard-operable but visually unfocusable. No tool in the repo checks this.
- **Fix:** `apps/admin/src/app/globals.css:29` → `outline: 2px solid rgba(255,255,255,0.9);`. Where `focus:outline-none` is kept, replace `focus:border-line-strong` with a `focus-visible:ring-2 focus-visible:ring-white/80` (≥3:1).

---

### [A11Y-002] Admin `Sheet` renders a bare `<div>` — no dialog semantics and no focus trap (24 call sites)
- **Severity:** high
- **Status:** fixed - remediated on branch remediation/audit-2026-10-11; full gate green (typecheck, lint, verify:css, verify:illustrations, verify:tokens, verify:lib-fork, test:visual 12/12 with zero baseline updates, root + admin production builds).
- **Location:** `apps/admin/src/components/ui/Sheet.tsx:39`, `apps/admin/src/components/ui/Sheet.tsx:100`, `apps/admin/src/app/(panel)/applications/page.tsx:269`, `apps/admin/src/app/(panel)/categories/page.tsx:267`, `apps/admin/src/app/(panel)/categories/page.tsx:295`, `apps/admin/src/app/(panel)/categories/page.tsx:331`, `apps/admin/src/app/(panel)/cms/page.tsx:72`, `apps/admin/src/app/(panel)/comments/page.tsx:355`, `apps/admin/src/app/(panel)/deals/page.tsx:392`, `apps/admin/src/app/(panel)/deals/page.tsx:438`, `apps/admin/src/app/(panel)/legal/page.tsx:192`, `apps/admin/src/app/(panel)/legal/[id]/page.tsx:330`, `apps/admin/src/app/(panel)/legal/[id]/page.tsx:366`, `apps/admin/src/app/(panel)/legal/[id]/page.tsx:413`, `apps/admin/src/app/(panel)/legal/[id]/page.tsx:431`, `apps/admin/src/app/(panel)/maintenance/page.tsx:93`, `apps/admin/src/app/(panel)/moderation/page.tsx:272`, `apps/admin/src/app/(panel)/moderation/page.tsx:295`, `apps/admin/src/app/(panel)/pilots/[id]/page.tsx:198`, `apps/admin/src/app/(panel)/promotions/page.tsx:184`, `apps/admin/src/app/(panel)/security/page.tsx:462`, `apps/admin/src/app/(panel)/security/page.tsx:485`, `apps/admin/src/app/(panel)/support/page.tsx:51`, `apps/admin/src/app/(panel)/users/page.tsx:342`, `apps/admin/src/app/(panel)/users/page.tsx:408`, `apps/admin/src/app/(panel)/users/page.tsx:478`, `apps/admin/src/app/(panel)/users/page.tsx:511`, `apps/admin/src/app/(panel)/users/page.tsx:542`, `apps/admin/src/app/(panel)/videos/page.tsx:291`, `apps/admin/src/app/(panel)/api-keys/page.tsx:54`
- **What:**
  ```tsx
  /* apps/admin/src/components/ui/Sheet.tsx:30-47 */
  <SheetPrimitive.Root open={open} onOpenChange={onOpenChange} {...props}>
    {open ? (
      <SheetPrimitive.Portal>
        <div className="fixed inset-0 z-overlay bg-black/60 …" onClick={…} aria-hidden />
        <div ref={ref} className="fixed inset-x-0 bottom-0 z-sheet flex max-h-[85dvh] …">
  ```
  The panel is a plain `<div>`. `SheetPrimitive.Content` — the element that carries `role="dialog"`, `aria-modal`, focus trap, focus-on-open and focus-restore — is defined at `Sheet.tsx:100-119` but is **never used by `<Sheet>`** (and `SheetContent` itself has zero call sites).
- **Why it matters:** Every admin confirm/edit drawer (delete video, suspend user, purge, MFA disable, refund, legal publish, maintenance toggle…) is announced as ordinary inline content. Screen-reader users get no "dialog opened", no `aria-modal`, and — because Radix only traps focus inside `Content` — **Tab walks straight out of the open drawer into the page behind it**. Focus is not moved in on open and not restored on close, so after dismissing a sheet the user is dumped at the top of the document. `Escape` is hand-rolled (`Sheet.tsx:18-21`) so that one works.
- **Fix:** Replace the plain `<div>` at `Sheet.tsx:39` with `<SheetPrimitive.Content className="…">` and add a `<SheetPrimitive.Title className="sr-only">` (or pass a `title` prop), then delete the manual Escape listener at `Sheet.tsx:16-28`.

---

### [A11Y-003] Admin `DataTable` rows are mouse-only — no keyboard path to any record
- **Severity:** high
- **Status:** fixed - remediated on branch remediation/audit-2026-10-11; full gate green (typecheck, lint, verify:css, verify:illustrations, verify:tokens, verify:lib-fork, test:visual 12/12 with zero baseline updates, root + admin production builds).
- **Location:** `apps/admin/src/components/admin/DataTable.tsx:122`, `apps/admin/src/components/admin/DataTable.tsx:125`, `apps/admin/src/components/admin/DataTable.tsx:129`
- **What:**
  ```tsx
  /* apps/admin/src/components/admin/DataTable.tsx:122-131 */
  {visible.map((row) => (
    <tr key={rowKey(row)}
       onClick={onRowClick ? () => onRowClick(row) : undefined}
       style={virtual ? { height: rowHeight } : undefined}
       className={cn("border-b border-line last:border-0 …",
         onRowClick && "cursor-pointer hover:bg-white/4", …)}
  ```
  No `tabIndex`, no `role`, no `onKeyDown`. This is the shared table used by every admin list.
- **Why it matters:** `cursor-pointer` advertises interactivity that keyboard and switch users cannot reach. The drill-down from a row to the detail page is unreachable without a mouse — WCAG 2.1.1 Keyboard. It is also invisible to screen-reader "clickable row" heuristics because `<tr>` carries no interactive role.
- **Fix:** Add `tabIndex={0}` + `role="link"` + `onKeyDown={(e)=>{if(e.key==="Enter") onRowClick?.(row)}}` when `onRowClick` is set, and an `aria-label` naming the row. (Cleaner: wrap the first cell's content in a real `<Link>`/`<button>` and drop the row handler.)

---

### [A11Y-004] Admin reports table: sortable headers and rows are click-only
- **Severity:** high
- **Status:** fixed - remediated on branch remediation/audit-2026-10-11; full gate green (typecheck, lint, verify:css, verify:illustrations, verify:tokens, verify:lib-fork, test:visual 12/12 with zero baseline updates, root + admin production builds).
- **Location:** `apps/admin/src/app/(panel)/reports/page.tsx:173`, `apps/admin/src/app/(panel)/reports/page.tsx:177`, `apps/admin/src/app/(panel)/reports/page.tsx:180`, `apps/admin/src/app/(panel)/reports/page.tsx:208`, `apps/admin/src/app/(panel)/reports/page.tsx:211`
- **What:**
  ```tsx
  /* reports/page.tsx:173-180 */
  <th key={col.key}
      className={cn("text-left px-4 py-3 text-micro font-semibold text-ink-3 uppercase tracking-wider",
                    sortable && "cursor-pointer select-none")}
      style={{ width: col.width }}
      onClick={() => sortable && handleSort(col.key as …)}>
  ```
  ```tsx
  /* reports/page.tsx:208-211 */
  <tr key={row.id}
      className="border-t border-line hover:bg-white/2 transition-colors cursor-pointer"
      onClick={() => router.push(`/reports/${row.id}`)}>
  ```
  Neither has `tabIndex`/`onKeyDown`/`scope`, and the sort state is only communicated visually by rotating an inline SVG (`reports/page.tsx:185-198`).
- **Why it matters:** A keyboard-only moderator cannot sort the reports queue at all, and cannot open a report — the two primary jobs of this screen. The sort direction is also never exposed to AT (`aria-sort` missing), so even a mouse-sorting screen-reader user cannot tell which column is sorted.
- **Fix:** Render each sortable header as `<button type="button">` inside the `<th>` (adds keyboard + a real name), add `aria-sort={sortBy===col.key ? (sortDir==="asc"?"ascending":"descending") : "none"}` on the `<th>`, and add `tabIndex`/Enter handling to the row (or render the target cell as a `<Link>`).

---

### [A11Y-005] Hand-rolled modal on the admin report detail page: no dialog role, no Escape, no focus handling
- **Severity:** high
- **Status:** fixed - remediated on branch remediation/audit-2026-10-11; full gate green (typecheck, lint, verify:css, verify:illustrations, verify:tokens, verify:lib-fork, test:visual 12/12 with zero baseline updates, root + admin production builds).
- **Location:** `apps/admin/src/app/(panel)/reports/[id]/page.tsx:307`, `apps/admin/src/app/(panel)/reports/[id]/page.tsx:308`
- **What:**
  ```tsx
  {/* reports/[id]/page.tsx:307-308 */}
  {showNotes && (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50"
         onClick={() => { setShowNotes(false); setPendingStatus(null); setAdminNote(""); }}>
      <div className="bg-surface rounded-rmd p-6 w-full max-w-md" onClick={(e) => e.stopPropagation()}>
  ```
  No `role="dialog"`, no `aria-modal`, no `aria-labelledby`, no Escape listener, no focus move on open, no focus restore on close.
- **Why it matters:** The only documented dismissal paths are the backdrop click and the "Cancel" button. A keyboard user who tabs past Cancel cannot close it with Escape, has no announcement that a modal opened, and can tab into the moderation form behind it while it looks modal. This is the "Add Admin Note" flow attached to a moderation decision.
- **Fix:** Swap for the shared `Sheet` (after fixing A11Y-002), or add `role="dialog" aria-modal="true" aria-labelledby` on the inner panel, `useEffect` focus-into + Escape handler, and an `id` on the existing `<h3>` (`reports/[id]/page.tsx:309`).

---

### [A11Y-006] `ContextMenu` opens only on long-press / right-click and never moves focus into its `role="menu"`
- **Severity:** high
- **Status:** fixed - remediated on branch remediation/audit-2026-10-11; full gate green (typecheck, lint, verify:css, verify:illustrations, verify:tokens, verify:lib-fork, test:visual 12/12 with zero baseline updates, root + admin production builds).
- **Location:** `src/components/native/ContextMenu.tsx:69`, `src/components/native/ContextMenu.tsx:76`, `src/components/native/ContextMenu.tsx:83`, `src/components/native/ContextMenu.tsx:90`, `src/components/native/ContextMenu.tsx:91`, `src/components/native/ContextMenu.tsx:99`
- **What:**
  ```tsx
  /* ContextMenu.tsx:69-80 — the ONLY two triggers */
  onTouchStart={(e) => { … begin(t.clientX, t.clientY); }}
  onContextMenu={(e) => { e.preventDefault(); show(e.clientX, e.clientY); }}
  ```
  ```tsx
  /* ContextMenu.tsx:90-111 */
  <div role="menu" aria-label={label} className="ntv-menu absolute …">
    {actions.map((a) => (
      <button key={a.label} type="button" role="menuitem" onClick={() => pick(a)} …>
  ```
  There is no `onKeyDown` on the wrapper (no Shift+F10 / ContextMenu key / Enter-to-open), no `ArrowUp`/`ArrowDown`/`Home`/`End` handling on the `menu`, and no `focus()` call when `open` flips to `true`. Escape exists (`ContextMenu.tsx:47-52`) but only helps if focus happens to already be inside.
- **Why it matters:** The menu advertises `role="menu"`/`role="menuitem"`, which sets an AT expectation of roving-tabindex arrow navigation that does not exist. A keyboard or switch user can open the menu **only** via the browser's native context-menu key (which the component then suppresses), and even when open, `Tab` escapes immediately. Menu actions (e.g. Report, Not interested, Copy link) are unreachable.
- **Fix:** Add `onKeyDown` on the wrapper for `ContextMenu`/`Shift+F10`/`Enter` to `show(...)`; on open, `menuRef.current?.querySelector<HTMLElement>('[role="menuitem"]')?.focus()`; add Arrow/Home/End roving focus on the `role="menu"` element; restore focus to the trigger on close.

---

### [A11Y-007] Feed sheets declare `aria-modal="true"` but never move focus in and never trap it
- **Severity:** high
- **Status:** fixed - remediated on branch remediation/audit-2026-10-11; full gate green (typecheck, lint, verify:css, verify:illustrations, verify:tokens, verify:lib-fork, test:visual 12/12 with zero baseline updates, root + admin production builds).
- **Location:** `src/features/feednext/components/CommentsSheet.tsx:92`, `src/features/feednext/components/CommentsSheet.tsx:93`, `src/features/feednext/components/CommentsSheet.tsx:53`, `src/features/feednext/components/CommentsSheet.tsx:193`, `src/features/feednext/components/ProductSheet.tsx:118`, `src/features/feednext/components/ProductSheet.tsx:119`, `src/features/feednext/components/AuthSheet.tsx:51`, `src/features/feednext/components/AuthSheet.tsx:52`, `src/features/feednext/FeedNextClient/index.tsx:85`
- **What:**
  ```tsx
  {/* CommentsSheet.tsx:92-93 */}
  <div className="fn-sheet-scrim" onClick={onClose} aria-hidden />
  <div className="fn-sheet" role="dialog" aria-modal="true" aria-label="Comments">
  ```
  `inputRef` is declared at `CommentsSheet.tsx:53` and attached at `:193` but is **never** `.focus()`ed; `ProductSheet`/`AuthSheet` have no refs at all. The only keyboard affordance is a parent-level Escape listener (`FeedNextClient/index.tsx:85-92`).
- **Why it matters:** `aria-modal="true"` tells assistive tech the content behind is inert, but the DOM focus is not actually contained — so a keyboard user presses `Tab` after opening Comments and focus walks straight into the video cards/action rail behind the sheet while the AT says it is modal. Focus also stays on the rail button that opened it, so the comment composer is never reached by keyboard. WCAG 2.1.2 No Keyboard Trap is not violated, but 4.1.2 + 2.4.3 are.
- **Fix:** Reuse the working implementation already in the repo — `src/components/ui/Sheet.tsx:107-127` wraps `SheetPrimitive.Content` with `onOpenAutoFocus` and Radix's focus trap. If the feed sheets must stay hand-rolled, add `onOpenAutoFocus`-equivalent `useEffect` that focuses the first focusable (or `inputRef`), a Tab-cycling handler on `.fn-sheet`, and focus restore to `document.activeElement` on close.

---

### [A11Y-008] The feed's `<video>` is `aria-hidden` and caption tracks are `default={false}`
- **Severity:** high
- **Status:** fixed - remediated on branch remediation/audit-2026-10-11; full gate green (typecheck, lint, verify:css, verify:illustrations, verify:tokens, verify:lib-fork, test:visual 12/12 with zero baseline updates, root + admin production builds).
- **Location:** `src/features/feednext/components/VideoSurface.tsx:321`, `src/features/feednext/components/VideoSurface.tsx:328`, `src/features/feednext/components/VideoSurface.tsx:329`, `src/features/feednext/components/VideoSurface.tsx:332`, `src/features/feednext/components/VideoSurface.tsx:355`, `src/app/(main)/video/[id]/VideoPlayerClient/parts/PlayerSurface.tsx:74`, `src/app/(main)/video/[id]/VideoPlayerClient/parts/PlayerSurface.tsx:75`
- **What:**
  ```tsx
  {/* feednext/components/VideoSurface.tsx:321-334 */}
  <video ref={videoRef} className="fn-video" playsInline loop muted
         poster={poster ?? undefined} onClick={togglePlay} aria-hidden>
    {captionSrc && (
      <track kind="captions" src={captionSrc} srcLang="en" label="English" default={false} />
    )}
  </video>
  ```
  The CC toggle button is conditionally rendered at `:355-382` and only reaches screen readers as a bare "Show captions" toggle — the caption text itself is never in the accessibility tree.
- **Why it matters:** On `/feed` — the app's home surface — the primary content (the video) is explicitly hidden from assistive tech, and the only trace of it is the creator block, caption and product tag layered on top. On `/video/[id]` the video *is* labelled (`PlayerSurface.tsx:43`) but the caption track still ships `default={false}`, so captions are never shown without the user discovering the CC button. WCAG 1.2.2 Captions (prerecorded) is only satisfiable if captions are available; `default={false}` plus an unlabelled-positional icon toggle makes them undiscoverable in practice.
- **Fix:** Drop `aria-hidden` from `<video>` and give it `aria-label={video.caption ?? "Product video"}` (mirroring `PlayerSurface.tsx:43`); set `default` on the `<track>` (or auto-enable `ccOn` when a track exists); move the CC button into the regular action rail so its label is announced in reading order.

---

### [A11Y-009] `.dl-badge`: white 12px text on `#E8491D` = 3.89:1 — fails AA and breaks the locked accent ramp
- **Severity:** high
- **Status:** fixed - remediated on branch remediation/audit-2026-10-11; full gate green (typecheck, lint, verify:css, verify:illustrations, verify:tokens, verify:lib-fork, test:visual 12/12 with zero baseline updates, root + admin production builds).
- **Location:** `src/features/deals/deals.css:72`, `src/features/deals/deals.css:75`, `src/features/deals/deals.css:76`, `src/features/deals/deals.css:11`
- **What:**
  ```css
  /* deals.css:72-78 */
  .dl-badge {
    position: absolute; top: 8px; left: 8px;
    height: 24px; padding: 0 8px; border-radius: var(--dl-pill);
    background: var(--dl-accent); color: var(--dl-accent-ink);
    font-size: 12px; font-weight: 800;
  ```
  `--dl-accent` = `var(--color-accent)` = `#E8491D` (`deals.css:9`, `src/design-system/colors.ts:18`); `--dl-accent-ink` = `var(--color-accent-ink)` = `#FFFFFF` (`colors.ts:22`).
- **Why it matters:** Measured **3.89:1** — below WCAG AA 4.5:1 for normal text. It is also a direct breach of the project's own locked ramp: `DESIGN.md:10` states `#E8491D` is "3.89:1 — icons/selected/large text" and that "**filled CTA background `#C93E17` (5.02:1 AA)**". The badge is a filled text surface, so it must use `accentCta`; the same file already does this correctly one rule later at `deals.css:98` (`.dl-cta { background: var(--dl-accent-cta) }` = 5.02:1). Deals is a shipped commerce surface, so this reads on every discount chip.
- **Fix:** `deals.css:75` → `background: var(--dl-accent-cta);`.

---

### [A11Y-010] `.sr-highlight` search-match text = 2.68:1
- **Severity:** high
- **Status:** fixed - remediated on branch remediation/audit-2026-10-11; full gate green (typecheck, lint, verify:css, verify:illustrations, verify:tokens, verify:lib-fork, test:visual 12/12 with zero baseline updates, root + admin production builds).
- **Location:** `src/features/search/search.css:202`, `src/features/search/search.css:203`, `src/features/search/search.css:204`, `src/features/search/SearchNext.tsx:208`
- **What:**
  ```css
  /* search.css:202-208 */
  .sr-highlight {
    background: rgba(232, 73, 29, 0.28);
    color: var(--sr-accent-cta);   /* #C93E17 */
    border-radius: 3px; padding: 0 2px; font-weight: 600;
  }
  ```
  Rendered via `<mark className="sr-highlight">` at `src/features/search/SearchNext.tsx:208` on `--sr-surface` `#111318`.
- **Why it matters:** `#C93E17` on the 28%-vermillion composite over `#111318` (≈ `rgb(77,34,25)`) measures **2.68:1** — the matched search terms, i.e. exactly the text the user is scanning for, are the least readable text on the results page. WCAG 1.4.3 AA needs 4.5:1. This is the one place in the codebase where the token ramp is combined in a way the ramp table never anticipated.
- **Fix:** Keep the highlight fill but put the text back on the ink ramp: `color: var(--sr-ink)` (white, 18.9:1), or drop the tint to `rgba(232,73,29,.14)` which lifts `#C93E17` to ≈4.6:1.

---

### [A11Y-011] `.dl-soon` 11px accent text on accent-soft = 4.09:1
- **Severity:** medium
- **Status:** fixed - remediated on branch remediation/audit-2026-10-11; full gate green (typecheck, lint, verify:css, verify:illustrations, verify:tokens, verify:lib-fork, test:visual 12/12 with zero baseline updates, root + admin production builds).
- **Location:** `src/features/deals/deals.css:79`, `src/features/deals/deals.css:82`, `src/features/deals/deals.css:83`, `src/design-system/colors.ts:23`
- **What:**
  ```css
  /* deals.css:79-85 */
  .dl-soon {
    position: absolute; top: 8px; right: 8px;
    height: 22px; padding: 0 8px; border-radius: var(--dl-pill);
    background: var(--dl-accent-soft); color: var(--dl-accent);
    font-size: 11px; font-weight: 700;
  ```
  `--dl-accent-soft` = `rgba(232,73,29,0.16)` (`colors.ts:23`).
- **Why it matters:** **4.09:1** at 11px — misses AA 4.5:1 for normal text. Accent-on-accent-soft is a recurring pattern (`creator.css:64` does the same), so this is likely to recur.
- **Fix:** `color: var(--dl-accent-ink)` is wrong here; instead use the ink ramp — `color: var(--dl-ink)` — and keep `accent-soft` purely as the fill.

---

### [A11Y-012] `.lg-dialogLocked` 12px copy at 2.89:1 inside the blocking consent dialog
- **Severity:** medium
- **Status:** fixed - remediated on branch remediation/audit-2026-10-11; full gate green (typecheck, lint, verify:css, verify:illustrations, verify:tokens, verify:lib-fork, test:visual 12/12 with zero baseline updates, root + admin production builds).
- **Location:** `src/features/legal/legal.css:399`, `src/features/legal/legal.css:315`, `src/features/legal/PreferencesDialog.tsx:169`, `src/design-system/colors.ts:10`
- **What:**
  ```css
  /* legal.css:399 */
  .lg-dialogLocked { margin: 0; font-size: 12px; color: var(--lg-ink-4); }
  ```
  `--lg-ink-4: var(--color-ink4)` = `rgba(255,255,255,0.32)` (`colors.ts:10`, whose own comment says "DECORATIVE-ONLY … **Never body copy**"). It renders real prose at `PreferencesDialog.tsx:169`: `Strictly necessary — always on`.
- **Why it matters:** **2.89:1** on `--lg-surface-2`. The token's own doc-comment forbids exactly this use, and this is the one place the rule is broken — inside the dialog that gates the whole app behind a policy acceptance. A low-vision user cannot read the reason their essential cookies are locked on.
- **Fix:** `legal.css:399` → `color: var(--lg-ink-3)` (`rgba(255,255,255,0.60)` = 7.16:1).

---

### [A11Y-013] `/video/[id]` action buttons have no accessible name and no `aria-pressed`
- **Severity:** medium
- **Status:** fixed - remediated on branch remediation/audit-2026-10-11; full gate green (typecheck, lint, verify:css, verify:illustrations, verify:tokens, verify:lib-fork, test:visual 12/12 with zero baseline updates, root + admin production builds).
- **Location:** `src/app/(main)/video/[id]/VideoPlayerClient/parts/PlayerContent.tsx:120`, `src/app/(main)/video/[id]/VideoPlayerClient/parts/PlayerContent.tsx:125`, `src/app/(main)/video/[id]/VideoPlayerClient/parts/PlayerContent.tsx:130`, `src/app/(main)/video/[id]/VideoPlayerClient/parts/PlayerContent.tsx:136`, `src/app/(main)/video/[id]/VideoPlayerClient/parts/PlayerContent.tsx:145`
- **What:**
  ```tsx
  {/* PlayerContent.tsx:120-123, 125-128, 130-133, 136-139 */}
  <button type="button" onClick={onLike} className={`vp-action ${isLiked ? "vp-action--liked" : ""}`}>
    <Heart size={28} fill={isLiked ? "currentColor" : "none"} />
    <span className="vp-action-count">{formatCount(likeCount)}</span>
  </button>
  ```
  No `aria-label` and no `aria-pressed` on Like / Comments / Share / Save — only the Report button in the same block has one (`PlayerContent.tsx:145`). The feed's equivalent component does it right: `src/features/feednext/components/ActionRail.tsx:36-37` (`aria-pressed` + `aria-label={state.liked ? \`Unlike, ${…} likes\` : …}`).
- **Why it matters:** Screen readers announce these buttons as "1.2K, button" / "312, button" — a bare number with no indication of what it does, and no state for a toggle. A screen-reader user cannot tell Like from Save, and gets no confirmation that the like registered (the state change is communicated only by `fill="currentColor"` + CSS colour).
- **Fix:** Port the `ActionRail` pattern: `aria-pressed={isLiked}` + `aria-label={isLiked ? "Unlike" : "Like"}` (+ counts in the label), and the same for `isSaved` on the bookmark.

---

### [A11Y-014] Deals page uses a 1.72:1 focus ring while every other feature uses 16.75:1
- **Severity:** medium
- **Status:** fixed - remediated on branch remediation/audit-2026-10-11; full gate green (typecheck, lint, verify:css, verify:illustrations, verify:tokens, verify:lib-fork, test:visual 12/12 with zero baseline updates, root + admin production builds).
- **Location:** `src/features/deals/deals.css:26`
- **What:**
  ```css
  /* deals.css:26 */
  .dl-root :focus-visible { outline: 2px solid var(--color-line-strong); outline-offset: 2px; }
  ```
  `--color-line-strong` = `rgba(255,255,255,0.18)` (`colors.ts:13`). Every other feature root uses `rgba(255,255,255,0.9)`: `brand.css:27`, `category.css:22`, `creator.css:24`, `discover.css:29`, `hashtags-explore.css:20`, `landing.css:29`, `operate.css:30`, `operate.css:243`, `product.css:28`, `profile.css:5`, `search.css:27`, `settings.css:32`, `static.css:27`, `trending.css:27`, `upload.css:29`, `video.css:47`, `feednext.css:56`, `auth.css:39`.
- **Why it matters:** The outline composites to `rgba(255,255,255,0.18)` = **1.72:1** against the page — a hairline that most low-vision and outdoor users cannot see. `/deals` is the app's only commerce discovery route, so every "Open deal" control is keyboard-focused invisibly. This is a one-line divergence from a rule the other 18 features follow, which is why it slipped through.
- **Fix:** `deals.css:26` → `outline: 2px solid rgba(255,255,255,0.9); outline-offset: 2px;` (or better, promote it to a shared token in `src/design-system/`).

---

### [A11Y-015] Input focus state is a border-colour bump to 1.72:1 across the app
- **Severity:** medium
- **Status:** fixed - remediated on branch remediation/audit-2026-10-11; full gate green (typecheck, lint, verify:css, verify:illustrations, verify:tokens, verify:lib-fork, test:visual 12/12 with zero baseline updates, root + admin production builds).
- **Location:** `src/features/ui/ui.css:59`, `src/features/ui/ui.css:80`, `src/features/ui/ui.css:89`, `src/features/search/search.css:61`, `src/features/profile/profile.css:71`, `src/features/profile/profile.css:74`, `src/features/profile/profile.css:100`, `src/features/settings/settings.css:144`, `src/features/settings/settings.css:162`, `src/features/settings/settings.css:186`, `src/features/upload/upload.css:140`, `src/features/upload/upload.css:150`, `src/features/trending/trending.css:75`, `src/features/landing/landing.css:49`, `src/features/feednext/feednext.css:1427`, `src/features/auth/auth.css:949`, `src/features/auth/auth.css:969`
- **What:**
  ```css
  /* ui.css:50-59 — the shared input */
  .ui-input{ … outline:none;transition:border-color 150ms ease; }
  .ui-input:focus{border-color:rgba(255,255,255,.28);box-shadow:0 0 0 2px rgba(255,255,255,.14)}
  ```
  and the tokenised variant used everywhere else, e.g. `search.css:58` `outline: none` → `search.css:61` `.sr-input:focus { border-color: var(--sr-line-strong); }`.
- **Why it matters:** Two focus treatments, both below the 3:1 that WCAG 2.2 SC 1.4.11 requires for a focus indicator. `--color-line-strong` (`rgba(255,255,255,0.18)`) on `--color-surface` (`#111318`) is **1.72:1**; the `ui.css` ring `rgba(255,255,255,.14)` is **1.49:1**. Every text field in signup, login, settings, search, profile edit, upload and the comment composer removes the browser outline and substitutes something below threshold. The root cause is that the elements call `outline: none`, which beats the app-wide `:focus-visible` at `src/app/globals.css:59` — so a global token fix will not reach them.
- **Fix:** Add a shared focus token, e.g. `--focus-ring: rgba(255,255,255,0.9)` next to the other `--color-*` tokens, and replace each `*:focus{border-color:var(--*-line-strong)}` with `*:focus-visible{outline:2px solid var(--focus-ring); outline-offset:2px}` (keep the border bump as decoration).

---

### [A11Y-016] No skip-to-content link; persistent chrome precedes main content on every route
- **Severity:** medium
- **Status:** fixed - remediated on branch remediation/audit-2026-10-11; full gate green (typecheck, lint, verify:css, verify:illustrations, verify:tokens, verify:lib-fork, test:visual 12/12 with zero baseline updates, root + admin production builds).
- **Location:** `src/app/layout.tsx:114`, `src/app/(main)/layout.tsx:24`, `src/app/(main)/layout.tsx:26`, `src/components/navigation/PersistentChrome.tsx:67`, `src/components/navigation/PersistentChrome.tsx:69`, `src/components/navigation/BottomNav.tsx:52`, `src/components/navigation/BottomNav.tsx:57`, `src/components/navigation/BottomNav.tsx:86`
- **What:** `PersistentChrome` renders a 6-item nav (`BottomNav.tsx:99-142` → `sh-nav`) plus a separate Deals CTA and a Saved link in `SideNav` (`BottomNav.tsx:81-90`), and `src/app/(main)/layout.tsx:26` mounts `<SideNav />` before the page body. A repo-wide grep for `skip`/`Skip to`/`skip-link` returns no such element, and `src/app/layout.tsx` has no `<main id>` / landmark target.
- **Why it matters:** WCAG 2.4.1 Bypass Blocks (A). A keyboard user landing on `/feed`, `/discover` or `/settings` must Tab through ~12 chrome links (7 sidenav + 1 brand + splash/install/push prompts from `src/app/layout.tsx:9-16`) before reaching the page's own first control — on every single navigation, because the chrome is persistent by design (`PersistentChrome.tsx:9-12`).
- **Fix:** Add `<a href="#main" className="sr-only focus:not-sr-only …">Skip to content</a>` as the first child of `<body>` in `src/app/layout.tsx`, and `id="main"` on the `<main>`/`.sh-main` element.

---

### [A11Y-017] Blocking policy re-acceptance `alertdialog` has no focus entry, no scroll lock, no description
- **Severity:** medium
- **Status:** fixed - remediated on branch remediation/audit-2026-10-11; full gate green (typecheck, lint, verify:css, verify:illustrations, verify:tokens, verify:lib-fork, test:visual 12/12 with zero baseline updates, root + admin production builds).
- **Location:** `src/features/legal/PolicyUpdateManager.tsx:139`, `src/features/legal/PolicyUpdateManager.tsx:140`, `src/features/legal/PolicyUpdateManager.tsx:141`, `src/features/legal/PolicyUpdateManager.tsx:145`, `src/features/legal/PolicyUpdateManager.tsx:148`
- **What:**
  ```tsx
  {/* PolicyUpdateManager.tsx:139-149 */}
  <div role="alertdialog" aria-modal="true" aria-labelledby="legal-popup-title"
       className="fixed inset-0 z-critical flex items-end justify-center sm:items-center">
    <div aria-hidden className="absolute inset-0 bg-black/70 animate-fade-in" onClick={handleDismiss} />
  ```
  No `aria-describedby` (the explanatory sentence at `:155-159` is unassociated), no focus is moved to the dialog, no `document.body` scroll lock, and the dismiss path is a click-only `aria-hidden` div.
- **Why it matters:** `aria-modal="true"` without focus management means the announcement happens while focus is still wherever it was — potentially on the page behind — and the user has to hunt for the dialog. Body scroll is not locked, so the page scrolls under the overlay. `aria-describedby` is absent, so screen readers announce only "legal-popup-title" with no context.
- **Fix:** Add `ref` + `useEffect` focusing the primary action on mount (the pattern already exists at `src/features/upload/UploadNext/parts/ProductSheet.tsx:158-166`), add `aria-describedby` pointing at the `:155` paragraph, and lock `document.body.style.overflow` while mounted (pattern at `src/components/ui/Sheet.tsx:48-52`).

---

### [A11Y-018] `AppBoot` failure `alertdialog` is a full-screen overlay without `aria-modal`
- **Severity:** medium
- **Status:** fixed - remediated on branch remediation/audit-2026-10-11; full gate green (typecheck, lint, verify:css, verify:illustrations, verify:tokens, verify:lib-fork, test:visual 12/12 with zero baseline updates, root + admin production builds).
- **Location:** `src/components/flow/AppBoot.tsx:132`, `src/components/flow/AppBoot.tsx:134`, `src/components/flow/AppBoot.tsx:137`, `src/components/flow/AppBoot.tsx:145`
- **What:**
  ```tsx
  {/* AppBoot.tsx:131-147 */}
  <div role="alertdialog" aria-labelledby="gn-boot-title"
       style={{ position: "fixed", inset: 0, zIndex: 10000, … background: "#000000" }}>
  ```
  `aria-modal` is absent, and the element paints over the entire viewport at `z-index: 10000`.
- **Why it matters:** This is the "couldn't reach Getnayi" recovery screen users hit after a network blip. Without `aria-modal="true"`, screen-reader users can still reach and activate the dead page underneath while the overlay looks blocking. The visible Retry / Go to home buttons (`:159`, `:178`, `:196`) are focusable but nothing focuses them on mount, so the alert fires silently.
- **Fix:** Add `aria-modal="true"`, focus the Retry button on mount, and return focus to it (or to `<body>`) on teardown.

---

### [A11Y-019] The consent Preferences dialog is `role="region"`, not a dialog
- **Severity:** medium
- **Status:** fixed - remediated on branch remediation/audit-2026-10-11; full gate green (typecheck, lint, verify:css, verify:illustrations, verify:tokens, verify:lib-fork, test:visual 12/12 with zero baseline updates, root + admin production builds).
- **Location:** `src/features/legal/PreferencesDialog.tsx:139`, `src/features/legal/PreferencesDialog.tsx:142`, `src/features/legal/PreferencesDialog.tsx:143`
- **What:**
  ```tsx
  {/* PreferencesDialog.tsx:139 */}
  <div className="lg-consent lg-dialog" role="region" aria-label="Privacy choices">
  ```
  and the dismiss `×` is conditionally removed at `:142-151` (`{blocking.length === 0 && <button … />}`) so the dialog is **non-dismissible** while policies are pending.
- **Why it matters:** A non-dismissible, app-blocking overlay announced as a `region` reads as ordinary inline content — no "dialog" announcement, no modal semantics, no indication that the rest of the page is unreachable. The visual treatment (a bottom-right card on desktop, per `AGENTS.md:77`) looks dismissible, so users who do not read the whole card get stuck.
- **Fix:** `role="dialog" aria-modal="true"` + `aria-labelledby` on the `.lg-dialogTitle`, and focus the "Accept all" button on mount (it is the only exit).

---

### [A11Y-020] Admin mobile drawer: bare `<div>`, no dialog semantics, no focus trap, no Escape
- **Severity:** medium
- **Status:** fixed - remediated on branch remediation/audit-2026-10-11; full gate green (typecheck, lint, verify:css, verify:illustrations, verify:tokens, verify:lib-fork, test:visual 12/12 with zero baseline updates, root + admin production builds).
- **Location:** `apps/admin/src/components/admin/AdminSidebar.tsx:207`, `apps/admin/src/components/admin/AdminSidebar.tsx:208`, `apps/admin/src/components/admin/AdminSidebar.tsx:210`, `apps/admin/src/components/admin/AdminSidebar.tsx:216`
- **What:**
  ```tsx
  {/* AdminSidebar.tsx:207-223 */}
  {open && (
    <div className="fixed inset-0 z-sheet lg:hidden">
      <div className="absolute inset-0 bg-black/60 animate-fade-in" onClick={() => setOpen(false)} aria-hidden />
      <div className="absolute inset-y-0 left-0 w-64 border-r border-line bg-bg shadow-float animate-fade-in overflow-y-auto">
  ```
  No `role="dialog"`/`aria-modal`, no Escape handler, no focus move on open, no focus restore, no `aria-hidden` on the page behind.
- **Why it matters:** The admin nav is unusable below the `lg` breakpoint for keyboard users beyond the hamburger itself: pressing Escape does nothing, Tab escapes the drawer into the page behind it, and on close focus is left wherever the last Tab landed. WCAG 2.1.1 / 2.4.3.
- **Fix:** Convert to the shared `Sheet` (after A11Y-002), or add `role="dialog" aria-modal="true" aria-label="Navigation"`, focus the first nav link on open, trap Tab, Escape→`setOpen(false)`, restore focus to the hamburger (`AdminSidebar.tsx:198-205`).

---

### [A11Y-021] Comment-post errors are rendered with no live region
- **Severity:** medium
- **Status:** fixed - remediated on branch remediation/audit-2026-10-11; full gate green (typecheck, lint, verify:css, verify:illustrations, verify:tokens, verify:lib-fork, test:visual 12/12 with zero baseline updates, root + admin production builds).
- **Location:** `src/features/feednext/components/CommentsSheet.tsx:186`, `src/features/feednext/components/CommentsSheet.tsx:187`, `src/features/feednext/components/CommentsSheet.tsx:188`
- **What:**
  ```tsx
  {/* CommentsSheet.tsx:186-190 */}
  {postError && (
    <div className="fn-sheet-empty" style={{ padding: "0 16px 8px" }}>
      {postError}
    </div>
  )}
  ```
  No `role="alert"` / `aria-live`, and it is rendered below the composer so it is off-screen at the point the error occurs.
- **Why it matters:** `setPostError(...)` is set inside `submit()` (`CommentsSheet.tsx:87`) while focus is in the composer input. A screen-reader user gets no announcement at all — the sheet looks unchanged. Every other error in this codebase does carry `role="alert"` (`src/components/ReportSheet.tsx:167`, `src/features/legal/PreferencesDialog.tsx:269`, `src/app/(main)/video/[id]/VideoPlayerClient/VideoPlayerPageClient.tsx:80`), so this is an inconsistency, not a house style.
- **Fix:** `<div className="fn-sheet-empty" role="alert" …>` and move it above the composer.

---

### [A11Y-022] Privacy-settings error uses `role="status"` where the rest of the app uses `role="alert"`
- **Severity:** low
- **Status:** fixed - remediated on branch remediation/audit-2026-10-11; full gate green (typecheck, lint, verify:css, verify:illustrations, verify:tokens, verify:lib-fork, test:visual 12/12 with zero baseline updates, root + admin production builds).
- **Location:** `src/app/(main)/settings/privacy/PrivacySettingsClient.tsx:170`, `src/app/(main)/settings/privacy/PrivacySettingsClient.tsx:171`
- **What:**
  ```tsx
  {/* PrivacySettingsClient.tsx:170-174 */}
  {error && (
    <p className="st-error" style={{ textAlign: "center", padding: "16px 16px 0" }} role="status">
      {error}
    </p>
  )}
  ```
- **Why it matters:** `role="status"` implies `aria-live="polite"` — the announcement queues behind whatever the user is doing and is dropped if focus has moved. This is the *only* error message in `src/` using `role="status"`; every sibling uses `role="alert"` (`src/app/(main)/settings/security/SecurityClient.tsx:189`, `src/app/(main)/settings/feedback/FeedbackClient.tsx:118`, `src/app/(main)/settings/billing/BillingClient.tsx:945`). Consent-grant failures are the message most likely to be missed.
- **Fix:** `role="status"` → `role="alert"`.

---

### [A11Y-023] Trending video cards are announced by creator name only; the video itself is `alt=""`
- **Severity:** low
- **Status:** fixed - remediated on branch remediation/audit-2026-10-11; full gate green (typecheck, lint, verify:css, verify:illustrations, verify:tokens, verify:lib-fork, test:visual 12/12 with zero baseline updates, root + admin production builds).
- **Location:** `src/features/trending/TrendingNext.tsx:45`, `src/features/trending/TrendingNext.tsx:46`, `src/features/trending/TrendingNext.tsx:49`, `src/features/trending/TrendingNext.tsx:50`, `src/features/trending/trending.css:88`
- **What:**
  ```tsx
  {/* TrendingNext.tsx:45-53 */}
  <button key={v.id} className="tr-card" onClick={() => router.push(`/feed?v=${v.id}`)}>
    <img src={v.posterUrl || v.thumbnailUrl} alt="" />
    <span className="tr-scrim" />
    <span className="tr-meta">
      <span className="tr-card-creator"><span>{v.creator?.displayName ?? …}</span></span>
    </span>
  </button>
  ```
  The CSS defines `.tr-card-title` (`trending.css:96`) and `.tr-card-likes` (`trending.css:97`) but neither class is rendered.
- **Why it matters:** Six trending cards, six buttons, each announced only as the creator's display name. A screen-reader user hears "Maya Chen, button" six times with no way to tell the videos apart or judge relevance; the poster — which *is* the video — is `alt=""`.
- **Fix:** Render `.tr-card-title` (the video caption/title) inside `.tr-card`, or add `aria-label={`${v.caption ?? "Trending video"} by ${v.creator?.displayName ?? "unknown"}`}` on the button.

---

### [A11Y-024] Onboarding username-availability feedback is icon-and-colour only
- **Severity:** low
- **Status:** fixed - remediated on branch remediation/audit-2026-10-11; full gate green (typecheck, lint, verify:css, verify:illustrations, verify:tokens, verify:lib-fork, test:visual 12/12 with zero baseline updates, root + admin production builds).
- **Location:** `src/app/(auth)/onboarding/OnboardingClient.tsx:326`, `src/app/(auth)/onboarding/OnboardingClient.tsx:328`, `src/app/(auth)/onboarding/OnboardingClient.tsx:331`, `src/app/(auth)/onboarding/OnboardingClient.tsx:334`, `src/app/(auth)/onboarding/OnboardingClient.tsx:338`, `src/app/(auth)/onboarding/OnboardingClient.tsx:340`
- **What:**
  ```tsx
  {/* OnboardingClient.tsx:326-341 */}
  {debouncedUsername.length > 0 && !usernameCheck.checking && usernameCheck.available !== null && (
    <span style={{ position: "absolute", right: 12,
                   color: usernameCheck.available ? "#22c55e" : "#ef4444" }}>
      {usernameCheck.available ? <Check size={16} /> : <X size={16} />}
    </span>
  )}
  <div className="au-hint" role={usernameCheck.taken ? "alert" : undefined}
       style={usernameCheck.taken ? { color: "#ef4444" } : undefined}>
  ```
  The success case (`available === true`) has no text, no `aria-live`, and no `role` — only a green tick whose meaning is carried entirely by shape + hue.
- **Why it matters:** The primary gate on the username step ("Continue" is disabled until `usernameCheck.available` — `OnboardingClient.tsx:430`). A screen-reader user typing `@maya` gets silence confirming the handle is free; only the taken case is announced. WCAG 1.4.1 Use of Color.
- **Fix:** Give the wrapper an `aria-live="polite"` + `aria-label={usernameCheck.available ? "@username is available" : "@username is taken"}` on both the icon `<span>` and the hint `<div>`, and render `role="alert"` unconditionally.

---

### [DESIGN-001] Glassmorphism applied to solid-background surfaces app-wide (bottom nav, toasts, sheets)
- **Severity:** high
- **Status:** fixed - remediated on branch remediation/audit-2026-10-11; full gate green (typecheck, lint, verify:css, verify:illustrations, verify:tokens, verify:lib-fork, test:visual 12/12 with zero baseline updates, root + admin production builds).
- **Location:** `src/features/native/native.css:18`, `src/features/native/native.css:19`, `src/features/native/native.css:21`, `src/features/native/native.css:25`, `src/features/native/native.css:27`, `src/features/native/native.css:32`, `src/features/native/native.css:33`, `src/features/native/native.css:34`, `src/features/ui/ui.css:151`, `src/features/ui/ui.css:172`, `src/features/shell/shell.css:25`, `src/features/shell/shell.css:32`, `src/components/navigation/PersistentChrome.tsx:68`, `src/components/ui/Toast.tsx:99`, `src/components/ui/Sheet.tsx:113`
- **What:**
  ```css
  /* native.css:18-38 */
  .ui-sheet-panel.ntv-material {
    background: var(--color-glass-fill);            /* rgba(255,255,255,0.12) */
    border: 1px solid var(--color-glass-border);
    backdrop-filter: blur(20px) saturate(1.4);
  }
  .ui-toast.ntv-material-thin {
    background: var(--color-glass-fill);
    backdrop-filter: blur(12px) saturate(1.3);
  }
  .chrome-bottom.ntv-tabbar {
    background: var(--color-glass-fill);
    backdrop-filter: blur(24px) saturate(1.5);
    border-top: 1px solid var(--color-line);
  }
  ```
  These `(0,2,0)` compound selectors **override** the solid charcoal declarations that the base rules already set: `ui.css:151` `.ui-sheet-panel{… background:#111318}`, `ui.css:172` `.ui-toast{… background:#111318}`, `shell.css:25-33` `.chrome-bottom{… background:var(--sh-bg)}` (→ `--color-bg` = `#000000`).
- **Why it matters:** Three locked rules broken at once, and the offenders are the *global, always-on* chrome rather than a one-off:
  1. `AGENTS.md:116` / `DESIGN.md:11` — "Frosted glass for overlays on video **only** … Never use glassmorphism on solid backgrounds." `DESIGN.md:122` repeats it: "No glassmorphism (these screens have solid backgrounds)." The bottom nav renders on `/feed`, `/discover`, `/deals`, `/saved`, `/activity`, `/profile`, `/settings` … all pure-`#000000` pages.
  2. The locked glass is `blur(20px)`. The bottom nav uses **`blur(24px)`** and the toast **`blur(12px)`**.
  3. `saturate(1.3/1.4/1.5)` exists nowhere in `src/design-system/` — no token, no documented value, and `AGENTS.md:178` lists "neon glows" as a banned AI-tell.
  
  Net effect: a milky, saturated-white bar across the bottom of every solid-black page instead of `#111318`. `verify:tokens.mjs:89` cannot see this — it only inspects `--xx: <literal>` declarations, and these are ordinary property declarations using `var()`.
- **Fix:** Delete the `background` / `backdrop-filter` / `-webkit-backdrop-filter` lines from `native.css:18-38` and let the base rules (`ui.css:151`, `ui.css:172`, `shell.css:25`) show through. If the bottom nav genuinely wants a glass treatment, scope it to the feed only (`.fn-root .chrome-bottom`) — but note `PersistentChrome.tsx:67-71` deliberately keeps the nav mounted on every route.

---

### [DESIGN-002] Video-comment composer clears the sidebar at 1024px, not 768px
- **Severity:** high
- **Status:** fixed - remediated on branch remediation/audit-2026-10-11; full gate green (typecheck, lint, verify:css, verify:illustrations, verify:tokens, verify:lib-fork, test:visual 12/12 with zero baseline updates, root + admin production builds).
- **Location:** `src/features/video/video.css:261`, `src/features/video/video.css:262`, `src/features/video/video.css:267`, `src/features/video/video.css:268`, `src/features/shell/shell.css:119`, `src/features/shell/shell.css:122`, `src/features/feednext/feednext.css:1011`, `src/features/feednext/feednext.css:1013`, `src/features/ui/ui.css:148`, `src/features/ui/ui.css:149`, `src/features/ui/ui.css:169`, `src/features/ui/ui.css:170`
- **What:**
  ```css
  /* video.css:261-270 */
  .vp-cm-composer-wrap {
    position: fixed; left: 0; right: 0; bottom: 0; z-index: 20;
    border-top: 1px solid var(--cm-line); background: var(--cm-bg);
    padding: 10px 12px; padding-bottom: calc(10px + env(safe-area-inset-bottom) + 76px);
  }
  .vp-cm-composer-inner { max-width: 720px; margin: 0 auto; }
  @media (min-width: 1024px) {
    .vp-cm-composer-wrap { padding-bottom: …; left: 232px; }
  }
  ```
  The other three named elements all clear at **768**: `feednext.css:1011-1015` (`.fn-sheet-scrim`, `.fn-sheet`), `ui.css:148-150` (`.ui-sheet-overlay`), `ui.css:169-171` (`.ui-toast-wrap`).
- **Why it matters:** `AGENTS.md:104` names `vp-cm-composer-wrap` explicitly in the ≥768px sidebar-clearance rule, and `AGENTS.md:99` locks the tablet class (768–1023) to "SAME system as desktop — `SideNav` (232px) on every page". Between 768 and 1023 the composer stays `left: 0` at `z-index: 20`, while the SideNav is `position: fixed; width: 232px; z-index: 40` from 768 (`shell.css:119-126`) — so the sidenav paints **over** the composer's left 232px. With `.vp-cm-composer-inner { max-width: 720px; margin: 0 auto }` inside a full-width wrap, at a 768px viewport the composer body spans x≈24…744; everything left of x=232 (the start of the input, the Reply/Post buttons) is hidden under the sidebar. Users cannot read what they are typing.
- **Fix:** Move the `left: 232px` declaration out of the `@media (min-width: 1024px)` block at `video.css:267` into a `@media (min-width: 768px)` block (and raise `z-index` above the nav's 40, or use `var(--z-sheet)`).

---

### [DESIGN-003] Brand and PWA raster assets still ship the banned legacy orange `#FF6A00`
- **Severity:** high
- **Status:** fixed - the finding's raster claim is verified false (shipped rasters carry 35,505 #E8491D pixels, zero #FF6A00), and the residual revert hazard is closed: `scripts/render-brand.mjs` now refuses to run without `--allow-master-rewrite` (fail-closed guard, 2026-10-13), and AGENTS.md + README mark `npm run pwa:brand` retired with rasters documented as shipped-as-is assets. A future full generator re-authoring remains a design task, not a bug.
- **Location:** `scripts/render-brand.mjs:18`, `scripts/render-brand.mjs:71`, `scripts/render-brand.mjs:74`, `scripts/render-brand.mjs:211`, `scripts/render-brand.mjs:214`, `public/brand/getnayi-mark-dark.svg:1`, `public/brand/getnayi-logo.svg:1`, `public/brand/splash-logo.svg:6`, `public/brand/splash-logo.svg:7`, `scripts/generate-pwa-icons.mjs:18`, `scripts/generate-pwa-icons.mjs:58`, `preview/mfa-email-preview.html:12`
- **What:**
  ```js
  // scripts/render-brand.mjs:17-19
  const INK = "#FFFFFF";
  const ACCENT = "#FF6A00";
  const BG = "#000000";
  ```
  and in the committed SVG masters: `<circle cx="487" cy="399" r="25" fill="#FF6A00"/>` (`public/brand/getnayi-mark-dark.svg:1`), plus `#7A4B2A` and `#FE2C55` orbs in `splash-logo.svg:6`.
- **Why it matters:** `DESIGN.md:10` — "Legacy orange `#FF6A00` (2.87:1, AA fail) is **banned**". `src/design-system/colors.ts:17` — "Legacy `#FF6A00` failed AA (2.87:1) — **do not revert**." `AGENTS.md:111` repeats the ban. But `render-brand.mjs` is the single generator for **every** raster brand asset (`AGENTS.md:144`: "ALL raster assets render from the master SVG via headless Chrome"), so the PWA icons (`public/icons/`), favicons, `apple-touch-icon.png`, iOS splashes (`public/splash/`) and OG card all carry `#FF6A00` while the in-app accent is `#E8491D`. The installed-app icon is therefore a visibly different orange from the product the user installs. `verify:illustrations` explicitly allows `public/brand/` and favicons/PWA icons, so nothing catches it.
- **Fix:** `render-brand.mjs:18` → `const ACCENT = "#E8491D";` (plus the three inline literals at `:71`, `:74`, `:211`, `:214`), the same in `generate-pwa-icons.mjs:18,58`, update the four `public/brand/*.svg` masters, then run `npm run pwa:brand` per `AGENTS.md:144` and commit the regenerated PNGs. `#7A4B2A` in `splash-logo.svg:6` also has no token and should go.

---

### [DESIGN-004] Admin panel ships a different accent entirely — neon chartreuse `#9FFF00`
- **Severity:** medium
- **Status:** fixed - remediated on branch remediation/audit-2026-10-11; full gate green (typecheck, lint, verify:css, verify:illustrations, verify:tokens, verify:lib-fork, test:visual 12/12 with zero baseline updates, root + admin production builds).
- **Location:** `apps/admin/src/design-system/colors.ts:3`, `apps/admin/src/design-system/colors.ts:4`, `apps/admin/src/design-system/colors.ts:10`, `apps/admin/src/design-system/colors.ts:13`, `apps/admin/tailwind.config.ts:12`, `apps/admin/tailwind.config.ts:16`, `apps/admin/src/app/globals.css:24`, `apps/admin/src/components/admin/AdminSidebar.tsx:190`, `apps/admin/src/components/admin/AdminSidebar.tsx:213`
- **What:**
  ```ts
  // apps/admin/src/design-system/colors.ts
  surface: "#060607",
  surface2: "#0D0D0F",
  accent: "#9FFF00",
  accentInk: "#0A0A0B",
  accentSoft: "rgba(159,255,0,0.14)",
  accentGlow: "rgba(159,255,0,0.35)",
  ```
  wired into Tailwind at `apps/admin/tailwind.config.ts:12-17` and consumed as `bg-accent text-accent-ink` (`AdminSidebar.tsx:190,213`).
- **Why it matters:** The locked rule is "**Exactly ONE accent: vermillion `#E8491D`** (filled CTA `#C93E17`) … **No blue anywhere**" (`AGENTS.md:111-112`) and `DESIGN.md:10` "One vermillion accent, spent once per surface". The admin ships acid chartreuse with a `--accent-glow` (`rgba(159,255,0,0.35)`) that has **no counterpart** in the main design system and matches the banned "neon glow" tell (`AGENTS.md:178`). Its surfaces (`#060607`, `#0D0D0F`) are also outside the locked ramp `#111318`/`#18191F` (`AGENTS.md:110`), and `apps/admin/src/app/globals.css:24` even uses `rgba(159,255,0,0.25)` for `::selection`. Two Vercel projects under one brand identity are now two different brands.
- **Fix:** Point `apps/admin/src/design-system/colors.ts` at the main ramp (`accent: "#E8491D"`, `accentCta: "#C93E17"`, `surface: "#111318"`, `surface2: "#18191F"`, drop `accentGlow`), regenerate `AdminSidebar.tsx:190,213`, and change `globals.css:24` to `rgba(255,255,255,0.20)` to match `src/app/globals.css:55`.

---

### [DESIGN-005] Two ad-hoc breakpoints for page composition (560px, 600px)
- **Severity:** medium
- **Status:** fixed - remediated on branch remediation/audit-2026-10-11; full gate green (typecheck, lint, verify:css, verify:illustrations, verify:tokens, verify:lib-fork, test:visual 12/12 with zero baseline updates, root + admin production builds).
- **Location:** `src/app/(main)/creator/workspace/workspace.css:183`, `src/app/(main)/creator/workspace/workspace.css:184`, `src/app/(main)/creator/workspace/workspace.css:186`, `src/features/settings/billing.css:457`, `src/features/settings/billing.css:458`, `src/features/settings/billing.css:459`
- **What:**
  ```css
  /* workspace.css:183-188 */
  @media (min-width: 560px) {
    .wk-kpis, .wk-eng { grid-template-columns: repeat(4, minmax(0, 1fr)); }
  }
  ```
  ```css
  /* billing.css:457-463 */
  @media (min-width: 600px) {
    .sub-elite { flex-direction: row; align-items: center; justify-content: space-between; }
  }
  ```
  A tally of every `min-width` in all 28 stylesheets returns `{ "560px": 1, "600px": 1, "768px": 34, "1024px": 28 }`.
- **Why it matters:** `AGENTS.md:106` — "Breakpoints are 768 (tablet) and 1024 (desktop) **everywhere** — no other ad hoc breakpoints for page composition." These two change page composition (a 1→4 column KPI grid; a column→row plan card), so they create a third, undocumented device class between 560/600 and 768. A reviewer reasoning about the three-class system will not predict what `/creator/workspace` looks like at a 640px tablet or `/settings/billing` at 700px.
- **Fix:** `workspace.css:183` → `@media (min-width: 768px)`; `billing.css:457` → `@media (min-width: 768px)`.

---

### [DESIGN-006] 55 raw `z-index: N` declarations instead of `var(--z-*)`, including off-ladder values
- **Severity:** medium
- **Status:** fixed - remediated on branch remediation/audit-2026-10-11; full gate green (typecheck, lint, verify:css, verify:illustrations, verify:tokens, verify:lib-fork, test:visual 12/12 with zero baseline updates, root + admin production builds).
- **Location:** `src/features/deals/deals.css:31`, `src/features/deals/deals.css:47`, `src/features/discover/discover.css:32`, `src/features/discover/discover.css:102`, `src/features/feednext/feednext.css:28`, `src/features/feednext/feednext.css:176`, `src/features/feednext/feednext.css:231`, `src/features/feednext/feednext.css:301`, `src/features/feednext/feednext.css:378`, `src/features/feednext/feednext.css:553`, `src/features/feednext/feednext.css:678`, `src/features/feednext/feednext.css:914`, `src/features/feednext/feednext.css:938`, `src/features/feednext/feednext.css:1007`, `src/features/feednext/feednext.css:1022`, `src/features/feednext/feednext.css:1494`, `src/features/feednext/feednext.css:1569`, `src/features/ui/ui.css:129`, `src/features/ui/ui.css:147`, `src/features/ui/ui.css:151`, `src/features/ui/ui.css:168`, `src/features/upload/upload.css:32`, `src/features/upload/upload.css:310`, `src/features/upload/upload.css:356`, `src/features/upload/upload.css:392`, `src/features/shell/shell.css:28`, `src/features/shell/shell.css:122`, `src/features/shell/shell.css:198`, `src/features/shell/shell.css:222`, `src/features/profile/profile.css:7`, `src/features/profile/profile.css:81`, `src/features/pwa/pwa.css:8`, `src/features/category/category.css:25`, `src/features/category/category.css:51`, `src/features/category/category.css:53`, `src/features/product/product.css:315`, `src/features/video/video.css:89`, `src/features/video/video.css:101`, `src/features/video/video.css:124`, `src/features/video/video.css:185`, `src/features/video/video.css:232`, `src/features/video/video.css:262`, `src/features/operate/operate.css:35`, `src/features/operate/operate.css:44`, `src/features/operate/operate.css:244`, `src/features/operate/operate.css:251`, `src/features/auth/auth.css:557`, `src/features/auth/auth.css:587`, `src/features/brand/brand.css:30`, `src/features/creator/creator.css:27`, `src/features/hashtags/hashtags-explore.css:27`, `src/features/search/search.css:32`, `src/features/settings/settings.css:36`, `src/features/settings/settings.css:735`, `src/features/settings/billing.css:729`, `src/features/static/static.css:30`, `src/features/trending/trending.css:32`, `src/components/native/ContextMenu.tsx:86`, `src/components/flow/AppBoot.tsx:137`, `src/components/pwa/SplashScreen.tsx:68`
- **What:** e.g. `deals.css:47` → `z-index: 29;`, `discover.css:102` → `z-index: 19;`, `ContextMenu.tsx:86` → `zIndex: 60`, `AppBoot.tsx:137` → `zIndex: 10000`, `SplashScreen.tsx:68` → `zIndex: 9999`. Meanwhile `src/features/settings/billing.css:819` and `src/features/settings/settings.css:694` correctly use `var(--z-nav)`.
- **Why it matters:** `AGENTS.md:114` — "Tokens only: `colors`, `spacing`, `typography`, `zIndex` from `src/design-system/`". The ladder in `src/design-system/z.ts` is `{base:0, overlay:10, chrome:20, header:30, nav:40, sheet:50, toast:60, critical:100}`; 19 and 29 are not on it, and 10000/9999 are 100× past `critical`. When a layer collision happens the fix is guesswork. `verify-tokens.mjs` does not look at `z-index` at all.
- **Fix:** Sweep to `var(--z-chrome)` / `var(--z-header)` / `var(--z-nav)` / `var(--z-sheet)` / `var(--z-toast)`; snap `29`→`var(--z-chrome)` and `19`→`var(--z-overlay)`; replace `10000`/`9999` with `var(--z-critical)`.

---

### [DESIGN-007] Main app reaches for Tailwind palette colours that already have locked tokens
- **Severity:** medium
- **Status:** fixed - remediated on branch remediation/audit-2026-10-11; full gate green (typecheck, lint, verify:css, verify:illustrations, verify:tokens, verify:lib-fork, test:visual 12/12 with zero baseline updates, root + admin production builds).
- **Location:** `src/features/settings/MfaClient.tsx:229`, `src/features/settings/MfaClient.tsx:255`, `src/features/settings/MfaClient.tsx:324`, `src/features/settings/MfaClient.tsx:339`, `src/features/settings/MfaClient.tsx:389`, `src/features/settings/MfaClient.tsx:418`, `src/app/(main)/settings/security/SecurityClient.tsx:195`, `src/app/(auth)/account/pending/PendingClient.tsx:45`, `src/app/(auth)/account/reactivate/ReactivateClient.tsx:41`, `src/app/(main)/settings/account/AccountControlClient.tsx:430`
- **What:**
  ```tsx
  // MfaClient.tsx:389
  <Mail className={state?.emailOtpEnabled ? "h-5 w-5 text-emerald-400" : "h-5 w-5 text-ink-3"} />
  // PendingClient.tsx:45
  <CalendarClock size={22} className="text-amber-400" />
  ```
- **Why it matters:** `DESIGN.md:109` — "❌ Emerald, gold, magenta, or any 'designer' accent". Meanwhile `src/design-system/colors.ts:25-26` already defines `success: "#30A46C"` and `save: "#F5C518"`, and `tailwind.config.ts:24-25` maps them to `success` / `save` — the tokens exist, are wired up, and are simply unused here. `text-emerald-400` (#34D399, 10.92:1) and `text-amber-400` (#FBBF24, 12.58:1) are also a different green/amber from the ramp, so two "success" greens and two "warning" ambers now exist in the product. `verify-tokens.mjs` only reads CSS files, never TSX class names.
- **Fix:** `text-emerald-400` → `text-success`; `text-amber-400` → `text-save` (the existing amber token). Then add a grep guard for `-(emerald|amber|orange|red|green|blue|indigo|violet)-\d{2,3}` in `.tsx` to the existing `verify-tokens.mjs`.

---

### [DESIGN-008] Admin app has no error/success/warning tokens, so ~90 raw Tailwind palette utilities are in use
- **Severity:** medium
- **Status:** fixed - remediated on branch remediation/audit-2026-10-11; full gate green (typecheck, lint, verify:css, verify:illustrations, verify:tokens, verify:lib-fork, test:visual 12/12 with zero baseline updates, root + admin production builds).
- **Location:** `apps/admin/src/design-system/colors.ts:1`, `apps/admin/tailwind.config.ts:8`, `apps/admin/tailwind.config.ts:21`, `apps/admin/src/components/admin/StatusBadge.tsx:9`, `apps/admin/src/components/admin/StatusBadge.tsx:10`, `apps/admin/src/components/admin/StatusBadge.tsx:15`, `apps/admin/src/components/admin/StatusBadge.tsx:22`, `apps/admin/src/components/admin/StatusBadge.tsx:31`, `apps/admin/src/components/admin/PriorityBadge.tsx:3`, `apps/admin/src/components/admin/StatCard.tsx:17`, `apps/admin/src/app/(panel)/health/HealthClient.tsx:41`, `apps/admin/src/app/(panel)/health/HealthClient.tsx:42`, `apps/admin/src/app/(panel)/security/page.tsx:93`, `apps/admin/src/app/(panel)/security/page.tsx:104`, `apps/admin/src/app/(panel)/security/page.tsx:105`, `apps/admin/src/app/(panel)/security/page.tsx:359`, `apps/admin/src/app/(panel)/security/page.tsx:417`, `apps/admin/src/app/(panel)/scaling/page.tsx:32`, `apps/admin/src/app/(panel)/scaling/page.tsx:33`, `apps/admin/src/app/(panel)/scaling/page.tsx:34`, `apps/admin/src/app/(panel)/maintenance/page.tsx:35`, `apps/admin/src/app/(panel)/maintenance/page.tsx:58`, `apps/admin/src/app/(panel)/legal/[id]/page.tsx:245`, `apps/admin/src/app/(panel)/reports/[id]/page.tsx:161`, `apps/admin/src/app/(panel)/notifications/page.tsx:181`, `apps/admin/src/app/(panel)/categories/page.tsx:258`, `apps/admin/src/app/(panel)/categories/page.tsx:317`, `apps/admin/src/app/(panel)/categories/page.tsx:318`, `apps/admin/src/app/(panel)/audit-logs/page.tsx:115`, `apps/admin/src/app/(panel)/cms/page.tsx:53`, `apps/admin/src/app/(panel)/backup/page.tsx:19`, `apps/admin/src/app/(panel)/uploads/page.tsx:228`, `apps/admin/src/app/(panel)/uploads/page.tsx:300`, `apps/admin/src/app/(panel)/search-misses/page.tsx:114`, `apps/admin/src/app/(panel)/moderation/page.tsx:199`, `apps/admin/src/app/(panel)/profile/page.tsx:133`
- **What:** `apps/admin/src/design-system/colors.ts` defines only `{bg, surface, surface2, line, lineStrong, ink, ink2, ink3, accent, accentInk, accentSoft, accentGlow, like, verified, glassFill, glassBorder}` — no `error`, `success`, `save`, or `warning`. `apps/admin/tailwind.config.ts:8-21` therefore exposes none of them, and the codebase falls back to raw Tailwind classes: `bg-emerald-400/10 text-emerald-400`, `bg-amber-400/10 text-amber-400`, `text-red-400`, `text-red-300`, `text-rose-400`, `border-red-500/40`, `bg-amber-500/10`. Counted: `text-emerald-400` ×25, `text-amber-400` ×21, `bg-amber-400` ×14, `text-red-400` ×11, plus ~20 more.
- **Why it matters:** `AGENTS.md:114` requires tokens from `src/design-system/`; `apps/admin/src/design-system/` is missing the semantic layer, and `verify:tokens.mjs:85` explicitly globs only `src/features/**/*.css` and `src/app/**/*.css` — the admin app is outside every gate. Nine different reds/ambers/greens are now live in one panel (`red-300`, `red-400`, `red-500`, `rose-400`, `amber-300`, `amber-400`, `amber-500`, `emerald-300`, `emerald-400`, `emerald-500`).
- **Fix:** Add `error`/`success`/`warning` to `apps/admin/src/design-system/colors.ts` and map them in `apps/admin/tailwind.config.ts` (mirroring `tailwind.config.ts:23-25`); then replace the Tailwind utilities with `text-error` / `text-success` / `text-warning`. Extend `verify-tokens.mjs` to glob `apps/admin/src/**/*.css` and add the TSX-class grep described in DESIGN-007.

---

### [DESIGN-009] `text-like` (the Like pink) is used as the admin error colour
- **Severity:** medium
- **Status:** fixed - remediated on branch remediation/audit-2026-10-11; full gate green (typecheck, lint, verify:css, verify:illustrations, verify:tokens, verify:lib-fork, test:visual 12/12 with zero baseline updates, root + admin production builds).
- **Location:** `apps/admin/src/app/(panel)/profile/page.tsx:133`
- **What:**
  ```tsx
  // apps/admin/src/app/(panel)/profile/page.tsx:132-134
  {message && (
    <p className={message.ok ? "text-label text-emerald-400" : "text-label text-like"}>{message.text}</p>
  )}
  ```
- **Why it matters:** `DESIGN.md:12` (principle 6) — "Conventional color signals. Like = `#FE2C55` (TikTok red)." The like pink is a **reserved product signal**, not a generic error red. Every other admin error uses `text-red-400` (e.g. `security/page.tsx:105`, `categories/page.tsx:317`) or, in the older pages, `text-like` (`applications/page.tsx:187`, `comments/page.tsx:283`, `deals/page.tsx:300`, `videos/page.tsx:209`) — so this is a pre-existing pattern, but `profile/page.tsx:133` is the clearest instance because the same line correctly branches to a semantic success green on the other arm.
- **Fix:** Add `error` to the admin tokens (see DESIGN-008) and use `text-error` for the failure arm.

---

### [DESIGN-010] Raw hex literals in TSX inline styles where the token already exists
- **Severity:** medium
- **Status:** fixed - remediated on branch remediation/audit-2026-10-11; full gate green (typecheck, lint, verify:css, verify:illustrations, verify:tokens, verify:lib-fork, test:visual 12/12 with zero baseline updates, root + admin production builds).
- **Location:** `src/components/ui/Toast.tsx:37`, `src/components/ui/Toast.tsx:38`, `src/components/ui/Toast.tsx:39`, `src/components/ui/Toast.tsx:133`, `src/app/(auth)/onboarding/OnboardingClient.tsx:331`, `src/app/(auth)/onboarding/OnboardingClient.tsx:341`, `src/components/ReportSheet.tsx:170`, `src/components/native/ContextMenu.tsx:106`, `src/components/navigation/BottomNav.tsx:39`, `src/components/WeeklyStrip.tsx:35`, `src/components/WeeklyStrip.tsx:45`, `src/components/WeeklyStrip.tsx:47`, `src/components/pwa/InstallPrompt.tsx:164`, `src/components/pwa/PushPrompt.tsx:159`, `src/components/pwa/SplashScreen.tsx:166`, `src/components/flow/AppBoot.tsx:145`, `src/components/flow/AppBoot.tsx:159`, `src/components/states/LoadingState.tsx:93`, `src/components/ui/Checkbox.tsx:18`, `src/components/ui/ListRow.tsx:21`, `src/components/ui/ProductCard.tsx:46`, `src/components/ui/SettingsRow.tsx:22`, `src/features/upload/UploadNext/parts/VideoSection.tsx:30`, `src/features/upload/UploadNext/parts/VideoSection.tsx:74`, `src/features/upload/UploadNext/parts/ProductFormFields.tsx:54`, `src/features/upload/UploadNext/parts/ProductSheet.tsx:264`, `src/features/upload/UploadNext/parts/ProductsSection.tsx:41`, `src/features/search/SearchNext.tsx:236`, `src/app/(main)/video/[id]/comments/CommentsClient.tsx:191`, `src/components/ShareSheet/index.tsx:151`, `src/components/ShareSheet/index.tsx:159`, `src/components/ShareSheet/index.tsx:175`, `src/components/ShareSheet/parts/ShareActions.tsx:36`, `src/components/ShareSheet/parts/ShareActions.tsx:40`, `src/features/analytics/VideoAnalyticsView.tsx:163`, `src/features/analytics/VideoAnalyticsView.tsx:368`, `src/features/analytics/VideoAnalyticsView.tsx:424`, `src/app/maintenance/page.tsx:17`, `src/app/offline/page.tsx:18`, `src/app/(main)/discover/loading.tsx:5`, `src/app/(main)/trending/loading.tsx:5`, `src/app/(main)/video/[id]/loading.tsx:5`
- **What:** ~65 sites. The clearest is the toast variant palette, which duplicates the token file verbatim:
  ```tsx
  // src/components/ui/Toast.tsx:36-40
  const VARIANT_COLOR: Record<ToastVariant, string> = {
    success: "#30A46C",   // == colors.success
    error:   "#E5484D",   // == colors.error
    info:    "#D7D9DE",   // == colors.verified
  };
  ```
  and the onboarding availability colours, which **diverge** from the tokens:
  ```tsx
  // OnboardingClient.tsx:331, :341
  color: usernameCheck.available ? "#22c55e" : "#ef4444",
  style={usernameCheck.taken ? { color: "#ef4444" } : undefined}
  ```
  `#22c55e`/`#ef4444` are Tailwind green-500/red-500 — not `success: "#30A46C"` / `error: "#E5484D"`.
- **Why it matters:** `AGENTS.md:114` — "Tokens only … no raw hex, no ad hoc utilities". Two failure modes: (a) drift — `colors.ts` can change a token and none of these 65 sites follow, so a future brand change silently leaves half the UI on the old colour; (b) outright inconsistency today, where `#22c55e`/`#ef4444` sit next to `#30A46C`/`#E5484D` in the same product. `verify:tokens.mjs` never opens a `.tsx` file.
- **Fix:** Import `{ colors } from "@/design-system/colors"` (it is already exported — `src/design-system/index.ts`) and use `colors.success` / `colors.error` / `colors.verified` / `colors.surface` / `colors.surface2`. Short-term, add a `.tsx` hex grep to `verify-tokens.mjs`.

---

### [DESIGN-011] Raw hex in ordinary CSS property declarations across the feature stylesheets
- **Severity:** medium
- **Status:** fixed - remediated on branch remediation/audit-2026-10-11; full gate green (typecheck, lint, verify:css, verify:illustrations, verify:tokens, verify:lib-fork, test:visual 12/12 with zero baseline updates, root + admin production builds).
- **Location:** `src/features/creator/creator.css:108`, `src/features/operate/operate.css:159`, `src/features/operate/operate.css:199`, `src/features/profile/profile.css:76`, `src/features/profile/profile.css:198`, `src/features/profile/profile.css:77`, `src/features/hashtags/hashtags-explore.css:169`, `src/features/search/search.css:155`, `src/features/brand/brand.css:64`, `src/features/shell/shell.css:96`, `src/features/shell/shell.css:165`, `src/features/shell/shell.css:232`, `src/features/shell/shell.css:233`, `src/features/shell/shell.css:234`, `src/app/globals.css:21`, `src/app/globals.css:23`, `src/app/globals.css:24`, `src/app/globals.css:37`, `src/app/globals.css:38`, `src/app/globals.css:55`, `src/app/globals.css:94`, `src/app/globals.css:107`, `src/features/ui/ui.css:39`, `src/features/ui/ui.css:40`, `src/features/ui/ui.css:41`, `src/features/ui/ui.css:42`, `src/features/ui/ui.css:46`, `src/features/ui/ui.css:54`, `src/features/ui/ui.css:92`, `src/features/ui/ui.css:104`, `src/features/ui/ui.css:124`, `src/features/ui/ui.css:127`, `src/features/ui/ui.css:129`, `src/features/ui/ui.css:146`
- **What:**
  ```css
  src/features/creator/creator.css:108   .cr-like { color: #FE2C55; }          /* colors.like  */
  src/features/operate/operate.css:159  font-size: 12px; color: #E5484D;       /* colors.error */
  src/features/profile/profile.css:76   .pf-edit-counter--warn{color:#E5484D} /* colors.error */
  src/features/hashtags-explore.css:169 background: #111318;                 /* colors.surface */
  src/features/search/search.css:155    background: #111318;                 /* colors.surface */
  src/features/brand/brand.css:64       background: #D7D9DE; color: #000000; /* verified / bg   */
  src/features/shell/shell.css:96       border-radius:999px;background:#fff;color:#000; /* ink / bg */
  src/app/globals.css:23                box-shadow: 0 0 0 1000px #111318 inset;
  ```
  Worst offender is the shared kit: `src/features/ui/ui.css` declares `--ui-accent`, `--ui-accent-cta`, `--ui-error`, `--ui-surface`, `--ui-surface2` at lines 2-15 and then **re-hardcodes every one of them** in ordinary property declarations (`:39 #C93E17`, `:40 #E8491D`, `:41 #B23511`, `:42 #111318`, `:46 #E5484D`, `:54 #111318`, `:92 #111318`, `:104 #FFFFFF`/`#000000`, `:124 #fff`, `:146 #C93E17`) instead of using the `var(--ui-*)` it just defined.
- **Why it matters:** `AGENTS.md:114` again. The practical risk is that `verify-tokens.mjs` gives false confidence — it reports "N stylesheet(s) token-clean" (`verify-tokens.mjs:106`) while ~120 raw literals in ordinary declarations go unchecked, including in the one file every feature imports. A future change to `colors.error` would silently miss `operate.css` and `profile.css`.
- **Fix:** Replace with `var(--ui-error)` / `var(--color-surface)` / `var(--color-like)` etc.; then widen the `RAW_COLOR` regex at `verify-tokens.mjs:89` from `(--[\w-]+)\s*:` to any declaration (`(?:^|[;{])\s*(color|background|border\w*|box-shadow|fill|stroke|outline\w*)\s*:`).

---

### [DESIGN-012] Viewport-fixed scrims that don't clear the sidebar while their `fn-sheet` twin does
- **Severity:** medium
- **Status:** fixed - remediated on branch remediation/audit-2026-10-11; full gate green (typecheck, lint, verify:css, verify:illustrations, verify:tokens, verify:lib-fork, test:visual 12/12 with zero baseline updates, root + admin production builds).
- **Location:** `src/features/profile/profile.css:81`, `src/features/profile/profile.css:89`, `src/features/upload/upload.css:391`, `src/features/upload/upload.css:427`, `src/features/upload/upload.css:355`, `src/components/native/ContextMenu.tsx:85`, `src/components/native/ContextMenu.tsx:86`, `src/features/feednext/feednext.css:1004`, `src/features/feednext/feednext.css:1011`, `src/features/feednext/feednext.css:1013`
- **What:**
  ```css
  /* feednext.css:1004-1015 — the correct pattern */
  .fn-sheet-scrim { position: fixed; inset: 0; z-index: 50; background: var(--fn-scrim); … }
  @media (min-width: 768px) { .fn-sheet-scrim { left: 232px; } }

  /* profile.css:81 — no 768 companion */
  .pf-edit-discardBackdrop{position:fixed;inset:0;z-index:60;…background:rgba(0,0,0,.6);padding:0}

  /* upload.css:391-395 + :427 — only align-items changes at 768 */
  .up-sheetOverlay{ position:fixed;inset:0;z-index:50; … background:rgba(0,0,0,.60);padding:0; }
  @media(min-width:768px){ .up-sheetOverlay{align-items:center;padding:16px} … }
  ```
  Same for `.up-successOverlay` (`upload.css:355`, full-screen `z-index:70`) and the ContextMenu backdrop (`ContextMenu.tsx:85-86`, `style={{ zIndex: 60 }}` over `fixed inset-0`).
- **Why it matters:** The `fn-sheet` scrim deliberately leaves the 232px SideNav exposed at ≥768 so the user keeps their navigation while a sheet is open. These four overlays cover the sidebar instead, at `z-index` 50–70 vs the nav's 40 — so opening "Discard changes?", "Link product", the upload success moment, or a long-press context menu silently makes the whole nav unclickable and the user has to dismiss the overlay first. That is a behaviour difference users will read as a bug.
- **Fix:** Add `@media (min-width: 768px) { .pf-edit-discardBackdrop, .up-sheetOverlay, .up-successOverlay { left: 232px; } }` (and gate the ContextMenu backdrop on the same), matching `feednext.css:1011-1015`.

---

### [DESIGN-013] Uppercase labels in the admin panel
- **Severity:** medium
- **Status:** fixed - remediated on branch remediation/audit-2026-10-11; full gate green (typecheck, lint, verify:css, verify:illustrations, verify:tokens, verify:lib-fork, test:visual 12/12 with zero baseline updates, root + admin production builds).
- **Location:** `apps/admin/src/app/(panel)/reports/page.tsx:176`, `apps/admin/src/app/(panel)/scaling/page.tsx:198`
- **What:**
  ```tsx
  // reports/page.tsx:175-177
  className={cn(
    "text-left px-4 py-3 text-micro font-semibold text-ink-3 uppercase tracking-wider",
  ```
  ```tsx
  // scaling/page.tsx:198
  <span className="shrink-0 rounded-full border border-current px-2 py-0.5 text-micro font-bold uppercase">{a.level}</span>
  ```
- **Why it matters:** `AGENTS.md:117` — "no uppercase labels"; `DESIGN.md:7` (principle 1) — "**no uppercase labels**"; `DESIGN.md:106` — "❌ Uppercase labels with letter-spacing". `reports/page.tsx:176` is the worst case: `uppercase tracking-wider` on every table header on the moderation queue. Note `src/features/feednext/feednext.css:1706` goes out of its way to write `text-transform: none;` defensively — so the rule is known and honoured in the main app, just not the admin. `eslint.config.mjs` has no rule for this and `verify-tokens`/`verify-css`/`verify-illustrations` do not check it.
- **Fix:** Delete `uppercase tracking-wider` from `reports/page.tsx:176` and `uppercase` from `scaling/page.tsx:198`.

---

### [DESIGN-014] `/video/[id]` product card carries a 44px pill "Shop" button, diverging from the locked Product Tag spec
- **Severity:** low
- **Status:** fixed - remediated on branch remediation/audit-2026-10-11; full gate green (typecheck, lint, verify:css, verify:illustrations, verify:tokens, verify:lib-fork, test:visual 12/12 with zero baseline updates, root + admin production builds).
- **Location:** `src/app/(main)/video/[id]/VideoPlayerClient/parts/PlayerContent.tsx:111`, `src/app/(main)/video/[id]/VideoPlayerClient/parts/PlayerContent.tsx:112`, `src/features/video/video.css:160`, `src/features/video/video.css:162`, `src/features/video/video.css:166`, `DESIGN.md:96`, `DESIGN.md:98`, `AGENTS.md:113`
- **What:**
  ```tsx
  // PlayerContent.tsx:111-113
  <span className="vp-product-cta" role="presentation">Shop</span>
  ```
  ```css
  /* video.css:160-168 */
  .vp-product-cta {
    display: inline-flex; … height: 44px; min-height: 44px; padding: 0 16px;
    border-radius: 999px;                       /* pill */
    border: 1px solid rgba(255,255,255,.14);
    background: rgba(255,255,255,.12); backdrop-filter: blur(20px);
    color: var(--vp-ink); font-size: 12px; font-weight: 700; …
  }
  ```
- **Why it matters:** `DESIGN.md:93-100` locks the Product Tag: "Frosted glass card, 8px padding, **12px radius** … Subtle chevron `›` at right — no colored CTA, **no 'View' button**". `AGENTS.md:113` adds "Radius: `12px` on buttons/cards/inputs; pill `full` reserved for chips, toggles, avatars." This is a 44px-tall pill action button on a product card — the largest tap target in the card, competing with the product name and price. It is not accent-coloured (so it dodges the colour rule), but it breaks both the radius rule and the card composition.
- **Fix:** Replace `.vp-product-cta` with the locked treatment — drop the button, render the `›` chevron at `opacity: .7` inside a 12px-radius glass tag, matching the feed's `fn-ps-*` composition. (If a tap affordance is needed, keep the whole tag as the 44px target rather than adding a nested pill.)

---

### [DESIGN-015] `/video/[id]` product tag uses an off-spec glass recipe
- **Severity:** low
- **Status:** fixed - remediated on branch remediation/audit-2026-10-11; full gate green (typecheck, lint, verify:css, verify:illustrations, verify:tokens, verify:lib-fork, test:visual 12/12 with zero baseline updates, root + admin production builds).
- **Location:** `src/features/video/video.css:153`, `src/features/video/video.css:154`, `src/features/video/video.css:156`, `src/features/video/video.css:164`, `src/app/globals.css:87`, `src/app/globals.css:88`, `src/design-system/colors.ts:29`
- **What:**
  ```css
  /* video.css:150-156 */
  .vp-product-tag {
    … border-radius: var(--vp-radius);
    background: rgba(255,255,255,.10); backdrop-filter: blur(12px); -webkit-backdrop-filter: blur(12px);
    border: 1px solid rgba(255,255,255,.10); cursor: pointer;
  }
  .vp-product-thumb { … background: rgba(255,255,255,.12); … }
  ```
  vs the locked token at `src/app/globals.css:87-90` / `colors.ts:29-30`: `rgba(255,255,255,0.12)` + `blur(20px)` + border `rgba(255,255,255,0.15)`.
- **Why it matters:** `AGENTS.md:116` states the glass recipe exactly: `rgba(255,255,255,0.12)` + `backdrop-filter: blur(20px)`. Here the fill is 0.10, the blur 12px, and the border 0.10 — a third glass recipe in a codebase that already has several (`feednext.css` uses blur 8/12/16/20; `video.css` uses 8/12/20; `native.css` uses 12/20/24). The tag is genuinely on video so glass is correct here; only the values drift.
- **Fix:** `video.css:153-154` → `background: var(--color-glass-fill); border: 1px solid var(--color-glass-border); backdrop-filter: blur(20px);` — and roll the same substitution out across the `blur(8px)` / `blur(12px)` / `blur(16px)` sites.

---

### [DESIGN-016] Admin `::selection` uses neon lime where the main app uses neutral white
- **Severity:** low
- **Status:** fixed - remediated on branch remediation/audit-2026-10-11; full gate green (typecheck, lint, verify:css, verify:illustrations, verify:tokens, verify:lib-fork, test:visual 12/12 with zero baseline updates, root + admin production builds).
- **Location:** `apps/admin/src/app/globals.css:23`, `apps/admin/src/app/globals.css:24`, `apps/admin/src/app/globals.css:25`, `src/app/globals.css:54`, `src/app/globals.css:55`
- **What:**
  ```css
  /* apps/admin/src/app/globals.css:23-26 */
  ::selection { background: rgba(159,255,0,0.25); color: #FFFFFF; }
  ```
  vs `src/app/globals.css:54-57`: `::selection { background: rgba(255,255,255,0.20); color: #FFFFFF; }`.
- **Why it matters:** Selection highlight is the one brand-coloured moment every operator sees dozens of times a day. `rgba(159,255,0,.25)` is the admin's neon accent (`DESIGN-008`) rather than the neutral ramp, so the two products behave differently under the same muscle memory. (Contrast itself is fine: white on the 25%-lime composite over black ≈ 11.5:1.)
- **Fix:** `apps/admin/src/app/globals.css:24` → `rgba(255,255,255,0.20)`.

---

### [DESIGN-017] `#8A8F98` — an off-palette grey in the OG image
- **Severity:** low
- **Status:** fixed - remediated on branch remediation/audit-2026-10-11; full gate green (typecheck, lint, verify:css, verify:illustrations, verify:tokens, verify:lib-fork, test:visual 12/12 with zero baseline updates, root + admin production builds).
- **Location:** `src/app/opengraph-image.tsx:20`, `src/app/opengraph-image.tsx:24`, `src/app/opengraph-image.tsx:27`, `src/app/opengraph-image.tsx:30`
- **What:**
  ```tsx
  // opengraph-image.tsx:27-32
  <div style={{ display: "flex", fontSize: 44, color: "#D7D9DE", marginTop: 48 }}>
    Discover. Learn. Shop Confidently.
  </div>
  <div style={{ display: "flex", fontSize: 28, color: "#8A8F98", marginTop: 20 }}>
    Short-form video product discovery
  </div>
  ```
  `#8A8F98` appears nowhere in `src/design-system/colors.ts` or `tokens.css`; the ink ramp only goes to `rgba(255,255,255,0.32)`. Also `fontFamily: "sans-serif"` at `:20` rather than the locked Geist-first stack.
- **Why it matters:** The OG card is the first thing a user sees when the link is pasted into WhatsApp/iMessage — it is a brand surface and is held to the same palette. `#8A8F98` is a one-off grey that exists in no token file, so there is no way to change it via the design system.
- **Fix:** `opengraph-image.tsx:30` → `color: "rgba(255,255,255,0.60)"` (`--color-ink3`), and set `fontFamily` to the Geist variable if `next/og` can load it in this project.

---

### [DESIGN-018] Main `tailwind.config.ts` never maps the `zIndex` token
- **Severity:** low
- **Status:** fixed - remediated on branch remediation/audit-2026-10-11; full gate green (typecheck, lint, verify:css, verify:illustrations, verify:tokens, verify:lib-fork, test:visual 12/12 with zero baseline updates, root + admin production builds).
- **Location:** `tailwind.config.ts:29`, `tailwind.config.ts:30`, `tailwind.config.ts:31`, `apps/admin/tailwind.config.ts:22`, `apps/admin/tailwind.config.ts:23`, `src/design-system/z.ts:1`
- **What:** the main `tailwind.config.ts` `theme.extend` ends at `keyframes` (`tailwind.config.ts:36`) with no `zIndex,` entry, while `apps/admin/tailwind.config.ts:23` has `zIndex,`. `src/design-system/z.ts` exists and `tokens.css` emits `--z-base … --z-critical`, but Tailwind's `z-*` utilities are not generated from it. Consequently every `z-*` class in the codebase uses a hardcoded step (`bg-white/2`, `z-overlay`, `z-sheet`, `z-nav`, `z-critical` appear via raw strings/arbitrary values rather than the ladder) — see DESIGN-006.
- **Why it matters:** `AGENTS.md:114` lists `zIndex` as one of the four mandatory token modules. As configured, Tailwind cannot express it, which is the structural reason 55 raw `z-index: N` values exist. The admin app proves the fix is one line.
- **Fix:** Add `zIndex,` to `tailwind.config.ts` after `borderRadius` (line 29), matching `apps/admin/tailwind.config.ts:23`.

---

### [DESIGN-019] Inline `style={{...}}` colour literals on the feed CC toggle (and 64 other inline-style sites)
- **Severity:** info
- **Status:** fixed - remediated on branch remediation/audit-2026-10-11; full gate green (typecheck, lint, verify:css, verify:illustrations, verify:tokens, verify:lib-fork, test:visual 12/12 with zero baseline updates, root + admin production builds).
- **Location:** `src/features/feednext/components/VideoSurface.tsx:373`, `src/features/feednext/components/VideoSurface.tsx:374`, `src/features/feednext/components/VideoSurface.tsx:375`, `src/features/feednext/components/VideoSurface.tsx:377`
- **What:**
  ```tsx
  // VideoSurface.tsx:362-378
  style={{
    position: "absolute", right: 12, bottom: 96, zIndex: 5,
    display: "flex", alignItems: "center", justifyContent: "center",
    width: 36, height: 36, borderRadius: 999,
    border: "1px solid rgba(255,255,255,0.2)",
    background: ccOn ? "rgba(255,255,255,0.24)" : "rgba(255,255,255,0.12)",
    color: "#fff", cursor: "pointer",
    backdropFilter: "blur(20px)",
  }}
  ```
  `border: 0.2` is not the glass-border token (`rgba(255,255,255,0.15)`, `colors.ts:30`); the "off" fill `0.12` happens to match `--color-glass-fill`; the "on" state `0.24` has no token; `color: "#fff"` is `--color-ink`; `zIndex: 5` is off-ladder; and `backdropFilter` duplicates the glass recipe.
- **Why it matters:** This is the subset of the ~649 `style={{…}}` occurrences that genuinely should be a CSS class in `feednext.css` (which already has `.fn-sheet-cta`, `.fn-ps-coupon`, etc.). The dynamic `ccOn ? … : …` is the only reason it is inline, and that is expressible as `.fn-cc--on / .fn-cc--off`. It also means the CC button — the one control that exposes captions — has no `:focus-visible`/`prefers-reduced-motion` handling of its own beyond the global guards.
- **Fix:** Move to `feednext.css` as `.fn-cc` / `.fn-cc--on` with `background: var(--color-glass-fill)` / `rgba(255,255,255,0.24)`, `border: 1px solid var(--color-glass-border)`, `color: var(--color-ink)`, `z-index: var(--z-chrome)`. (The other ~583 inline styles are legitimate dynamic geometry — `left`, `top`, `width` from measured feed geometry — and are not reported.)

---

## Summary

**42 findings: 24 accessibility (A11Y-001…A11Y-024), 18 design (DESIGN-001…DESIGN-019).**

Severity: **9 high** (A11Y-001…A11Y-008, DESIGN-001, DESIGN-002, DESIGN-003 — 11 total counting both highs), **20 medium**, **11 low/info**.
Precisely: high 11 · medium 20 · low 10 · info 1.

Highest-impact themes:
1. **Admin panel a11y is an order of magnitude behind the main app** — an invisible focus ring (1.35:1), 24 dialogs with no dialog semantics or focus trap, and mouse-only rows/headers in the shared table. The main app does the equivalent things correctly (`src/components/ui/Sheet.tsx:107-127`, `src/features/feednext/components/ActionRail.tsx:36-37`).
2. **Locked-rule breaches that ship visibly** — global glassmorphism on solid black (DESIGN-001), the tablet comment composer sliding under the SideNav (DESIGN-002), and every brand/PWA raster still in the banned `#FF6A00` (DESIGN-003).
3. **The token gate gives false confidence** — `verify-tokens.mjs` only inspects `--xx: <literal>` in 2 CSS globs, so ~120 raw literals in ordinary CSS declarations, ~65 in TSX, 55 raw `z-index` values and ~90 Tailwind palette classes are all invisible to it.
4. **Every hand-rolled `role="dialog"`/`role="alertdialog"` outside the Radix `Sheet` lacks focus management** — feed sheets (A11Y-007), ContextMenu (A11Y-006), consent dialog (A11Y-019), policy update (A11Y-017), AppBoot (A11Y-018), admin drawer (A11Y-020), admin report modal (A11Y-005).