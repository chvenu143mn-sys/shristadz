# Consolidated EGM Review — `docs/uiux-spec/00-master-guide.md`

**Review mode:** Consolidated
**Date:** 2026-11-14
**Reviewers:** egm-zoom-out, egm-comprehension, egm-design, egm-style, egm-inventive-catalyst, egm-implementation-readiness, egm-codebase-details
**Standard applied:** zoom-out-standard.md + feature-spec-standard.md + implementation-readiness-standard.md
**Status:** REVIEW COMPLETE (7 of 8 lenses) — 1 Blocker (design: Alternatives Rule), 12 Majors total.

---

## Findings

### 🔴 Blocker

**B1. Alternatives Rule fails outright (design).**
The guide prescribes a single design path (one token system, one 3-device layout law, one feed geometry) with no evaluation of alternatives anywhere in the series — no rejected options, no concrete rationale (e.g., adaptive reskin vs separate mobile PWA, CSS-only vs JS-derived geometry, framework design systems vs hand-rolled tokens). The standard requires mandatory alternatives with documented trade-offs; this is a hard fail.

### 🟡 Majors

**M1. Garbled double-negative sentence inverts a load-bearing rule (comprehension, zoom-out, style).**
Line 40: "Never keep `--sh-navcol: 232px` fallback usage out" reads as the opposite of the intended rule (keep the fallback — `.sh-sidenav` renders outside `.sh-root` on `/feed`). A naive reader cannot reconstruct whether to keep or remove it. Recommend: "Never remove the `--sh-navcol: 232px` fallback — `.sh-sidenav` renders outside `.sh-root` on `/feed`."

**M2. `deriveFeedGeometry` / `FeedNextClient` referenced but never defined (comprehension).**
Tablet row says "deriveFeedGeometry suppresses dock on desktop only" — no function/component definition, no file, no link. The reader cannot reconstruct CSS-vs-geometry responsibilities.

**M3. Scope claim covers surfaces 00 never specifies (comprehension).**
"Entire UI/UX across 3 device classes" but video detail width, auth routes, legal/static pages, and admin composition are absent from 00 (only deferred to Part files for screen totals). Either enumerate or explicitly defer each page group.

**M4. No Risks & Limits section (design, style).**
No failure modes, mitigations, or scalability/security implications — e.g., token/verification drift across the two lib trees, visual-regression exposure of the `test:visual` zero-baseline rule, accessibility/reduced-motion coverage beyond one AA claim.

**M5. No Goals/Non-Goals or success metrics (design).**
"Rebuild the full UI/UX surface" is unmeasurable; no acceptance criteria, no definition of done for the rebuild or each Part; only a screen-count pointer to Part 02.

**M6. Unmitigated geometry risk at the 1024 boundary (design).**
SideNav 232px + stage 440px + rail (max 340px) ≈ 1012px minimum content — at exactly 1024px only ~12px slack before gutters; no stated minimum-viewport guard, shrink strategy, or overflow behavior; fixed `left:232px` overlays further assume the sidebar is always 232px. No risk discussion or mitigation in the doc.

### 🟢 Nits

- **N1.** Blanket ban "no emerald/gold designer accents" conflicts with shipped `--color-success: #30A46C` / `--color-save: #F5C518` tokens — clarify semantic-state exemption (zoom-out).
- **N2.** Missing `.` prefix on `vp-cm-composer-wrap` (siblings have `.`) (zoom-out).
- **N3.** Verification gate omits `npm run build` (AGENTS.md adds temp-copy build) (zoom-out).
- **N4.** Version 2026-10-20 predates known changes (ConsentBanner → PreferencesDialog, landing/waitlist removal) — no freshness mechanism (zoom-out).
- **N5.** `rmd`/`AA` shorthand undefined (comprehension).
- **N6.** Frosted-glass vs translucent-white boundary not explicit (video is the only exception) (comprehension).
- **N7.** "Never mixed" could misread as "identical classes" (comprehension).
- **N8.** Bunny named without definition/link (comprehension).
- **N9.** Part file formats not described (component recipes/click-trees) (comprehension).
- **N10.** DESIGN.md path not given; drift notes format unspecified (comprehension).
- **N11.** "always-follow" introduced without definition; "disc gimmicks" vague; press color `#B23511` appears only here (should be tokenized in Part 01) (style).
- **N12.** "do not drift / Match exactly" redundant; first-person "we" vs second-person voice mixing; CSS-in-prose notation inconsistent (style).
- **N13.** Stale consent reference: build order says "consent overlay", but per AGENTS.md (2026-10-06) `ConsentBanner` was replaced by `PreferencesDialog` (`.lg-consent`) before this doc's 2026-10-20 version (design).
- **N14.** Gate list incomplete: omits `npm run build` (temp copy) and admin-app gates (design).
- **N15.** "pill `999px`" vs canonical token `--radius-full: 9999px` (local aliases use 999px); no behavioral impact (codebase-details).
- **N16.** Double-negative sentence confirmed present; substance correct (`.sh-sidenav` + `.sh-root` padding use `var(--sh-navcol, 232px)`) (codebase-details).
- **N17.** Token inventory, gate commands, hex values, breakpoints (768/1024 only), browse measures (960/720), feed classes (`.fn-root` 440px, `.fn-dt-right` 340px, `.fn-dock` hidden ≥1024), overlay-clearing rule for all four named classes, and `deriveFeedGeometry` desktop-only dock suppression all verified against code — no drift (codebase-details).

### 🟡 Majors (inventive, implementation-readiness)

- **M7.** "CODE wins" vs "rebuild from this guide": once Part files drift, the executing agent has two competing authorities with no reconciliation beyond "code wins" — the spec's core function decays. Transform: make `src/design-system/` tokens + `test:visual` baselines the single source of truth (executable spec), generate Part 01 from them (inventive).
- **M8.** Tablet row declares "SAME system as desktop" yet the feed returns products to the in-video dock and suppresses the rail — a third, hybrid composition contradicting "never mixed". Transform: container queries with a fluid stage (inventive).
- **M9.** Fixed 440px stage / ~520px column with no defined behavior below those widths; 320–375px viewports unaddressed; baselines captured at fixed viewports (inventive).
- **M10.** "Apply part only" mode conflicts with the zero-baseline visual policy: partially applying a Part changes pixels without being a redesign — implementer cannot know whether updating baselines is legitimate (impl-readiness).
- **M11.** No grafting strategy: guide framed as greenfield rebuild yet claims applicability to the live app; no merge procedure for already-shipped code (impl-readiness).
- **M12.** Stale-doc risk: set dated 2026-10-20, codebase moved after (consent → PreferencesDialog, landing A/B removed, scheduled-posting removed); build order can steer toward rebuilding removed surfaces (impl-readiness).

---

## Verdict

**Coherent and mostly verified against the repo** (Part files 01–04 and `src/design-system/` exist; codebase-details confirms zero drift in tokens/gates/breakpoints/feed geometry). One Blocker (B1 — Alternatives Rule), with the biggest risks being the inverted `--sh-navcol` sentence (M1), undefined mechanisms (M2), unhandled surface classes (M3), the missing Risks/Goals sections (M4/M5), the 1024px geometry edge (M6), and the apply-mode/graft/staleness issues (M10–M12). Cheap, structural fixes.
