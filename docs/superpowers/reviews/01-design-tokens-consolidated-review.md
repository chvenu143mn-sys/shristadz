# Consolidated EGM Review — `docs/uiux-spec/01-design-tokens.md`

**Review mode:** Consolidated
**Date:** 2026-11-14
**Reviewers:** egm-zoom-out, egm-comprehension, egm-design, egm-structural, egm-style, egm-inventive-catalyst, egm-implementation-readiness, egm-codebase-details
**Standard applied:** zoom-out-standard.md + feature-spec-standard.md + implementation-readiness-standard.md
**Status:** REVIEW COMPLETE (8 of 8 lenses) — 2 Blockers (codebase-details: stale legacy alpha values, z-index mismatch); internal-consistency issues concentrated in the token-vs-measured-recipe mismatch and the enforcement story.

---

## Findings

### 🟡 Majors

**M1. Canonical 8-step type scale contradicts the doc's own measured recipes (zoom-out).**
§2.2 declares 12/13/14/15/16/18/24/28px canonical; §2.3 and §7 recipes consistently use off-scale sizes (10px, 11px, 12.5px, 13.5px, 14.5px, 17px, 19px). Two claims of truth that cannot both hold; a build agent will pick the wrong layer. Widen the scale or explicitly demote §2.2 to baseline reference.

**M2. "One accent per surface" conflicts with Deals card recipes (zoom-out).**
§11.6 exempts `.dl-cta` as the single accent, but §7.3 specifies `.dl-badge` as filled `--color-accent-cta` on the same card — two solid-vermillion fills. Extend the exemption to the badge or specify `.dl-badge` as accent-soft.

**M3. Absolute "no raw hex" claim vs documented rgba literals (comprehension).**
"How to use #1/#2" says "Never write raw hex/rgba", but §1.3, §7 recipes, and §8.3 routinely specify `rgba(255,255,255,.08/.12/.14)`, scrim `rgba(0,0,0,.6)`, hover `rgba(255,255,255,.05)`. State exactly what the gate scans and what anomalies are allowed.

**M4. Line-alpha family contradicts named token values (comprehension).**
§1.3 maps `.08/.12/.14` to the soft/line/strong family, but `--color-line` = `.10`, `--color-line-soft` = `.06`, `--color-line-strong` = `.18`. Reconcile or correct the mapping claim.

**M5. Manual mirror of code = guaranteed drift (zoom-out).**
Hundreds of file/line anchors + full component-value recipes duplicate what CSS defines, with no drift guard (DEBT-003 pattern). Keep governance surface only, or generate concrete values from `tokens.css`/CSS.

**M6. Two parallel bottom-sheet systems canonized (zoom-out).**
`.ui-sheet-panel` vs `.fn-sheet-panel` (440 vs ≤480px, different shadows/motion) plus NTV menu family — flag as debt rather than canonize both.

**M7. Alternatives Rule and Risks & Limits absent (design, structural, style).**
No evaluated-and-rejected alternatives (bans are asserted — Geist-only, pure-black, vermillion, 4px grid, lucide-only — without documented trade-offs beyond a few contrast numbers). No explicit failure-mode/limits section (CI gates are listed as facts, not mitigations; scheme drift, token proliferation, contrast drift at alpha values, generated-tokens staleness implicit but never owned).

**M8. Enforcement claim is wider than the gate (style, structural).**
"Every color goes through a token… machine-enforced" then describes a gate that only scans feature stylesheet custom properties for new raw literals — inline styles/JS/`<svg>` attrs are outside it. Calibrate the claim to the actual enforced scope.

**M9. Token values diverge from documented real usages (style).**
`--shadow-card` 0.40 vs .32; `--shadow-sheet-up` .45 vs .5; `--color-accent-soft` .16 vs .12; ink3 ~7:1 vs ≈7.5:1. Under "code wins, tokens are truth", reconcile or add an explicit known-deviations list.

**M10. `/product` width family is contradictory across the suite (structural).**
Master guide groups product under 960px-wide browse; Part 01 §9 (code-cited `product.css:30`) places it in the 720px narrow family; AGENTS.md agrees with the master guide. The suite disagrees with itself on a layout-critical fact.

### 🟢 Nits

- **N1.** `ntv-*` utility prefix used ~12×, never expanded (comprehension).
- **N2.** §8.1 `--press-scale` value corrupted: "small e.sh�let items .98" (U+FFFD) — likely "small e.g. sheet items .98" (comprehension, zoom-out, design, structural, style).
- **N3.** §3.2 "coupon blocks,Communications" typo (comprehension, design, style).
- **N4.** ink3 contrast "~7:1" vs "≈7.5:1" in drift note 9 (comprehension, zoom-out).
- **N5.** Token→utility hyphenation rule never stated (comprehension).
- **N6.** Compact shorthand (h36, pad 0/16, font 13…) not introduced (comprehension).
- **N7.** `--dur-sheet` 300ms vs animation table 260ms; JS `pop .15` vs CSS `fn-pop` 280ms — no authoritative number (comprehension, design).
- **N8.** `--shadow-card` token 0.40 vs on-video recipe 0.32 (zoom-out).
- **N9.** §7.3 "accent-icta" typo for `accent-cta` (style).
- **N10.** Malformed token `var(--color-line-or-.08)`; "badge-check when tints" unclear; "Noto Sans" parenthetical garbled; "Skeleton fill none" row misplaced; `fn-flash` raw `z-index:15` contradicts z-ladder (15<50 scrim); `rgba(17,19,24,.96-.97)` range notation ambiguous; no admin-token statement (design, structural).
- **N11.** "vermillion" vs "vermilion" inconsistent; stray "key" in radius list; "opacity 0 → 0/1" garbled (style).
- **N12.** `--color-accent-hover` = `--color-accent` exactly (redundant token); `--color-accent-soft` .16 vs documented usage .12; two parallel sheet systems with no usage rule; in-app brand mark carries inline hex despite the no-hex rule; Geist latin-only subset for India market (inventive, impl-readiness).
- **N13.** Malformed regeneration instruction: `npm run design:tokens → scripts/gen-tokens.mjs` arrow-notation not executable as written (impl-readiness).
- **N14.** Line-number references (css:NN) will silently rot (impl-readiness).

### 🟡 Majors (inventive, implementation-readiness)

- **M11.** Raw-literal rule contradiction: headline "never write raw hex/rgba" (machine-gated) coexists with dozens of sanctioned literal rgba values throughout the spec; `verify-tokens.mjs` only blocks new raw literals inside custom properties. Transform: extract-and-verify postcss plugin resolving all rgba literals to tokens (inventive).
- **M12.** Hit-target contract aspirational: 44×44px minimum vs shipped h36 buttons, 10–11px labels; `::after` hit insets cover only some controls (inventive).
- **M13.** Accent size contract conflict: §1.4 restricts accent to large text ≥17px/700, recipes mandate accent at 10–14px — no reconciliation (impl-readiness).
- **M14.** Not an implementation plan under the standard: no phased partition, no change-scoped file allowlist, no per-change test plan; usable as reference only (impl-readiness).
- **M15.** Token system contradicts its own shipped values (`--dur-sheet` 300 vs 260ms, `--shadow-sheet-up` .45 vs .5); `verify-tokens` never compares usage (inventive).

### 🔴 Blockers (codebase-details)

- **B1.** Documented values are stale legacy alpha — shipped `colors.ts` + `tokens.css` emit solid hex composites: ink2 `rgba(255,255,255,.70)`→`#B8B8B8`; ink3 `.60`→`#A0A0A0`; ink4 `.32`→`#5D5D5D`; line `.10`→`#292929`; line-soft `.06`→`#1F1F1F`; line-strong `.18`→`#3C3C3C`; accent-soft `rgba(232,73,29,.16)`→`#331A13`. The doc's own "code wins" header makes these core value tables incorrect.
- **B2.** `--z-critical` stated as `100`; `z.ts`/`tokens.css` emit `9999`.

### 🟡 Majors (codebase-details)

- **M16.** Feed topbar uses `--z-header`/30, not z-chrome/20; `fn-flash` badge is `var(--z-overlay)` =10, not z-index 15.
- **M17.** §10 cites `notification-icon-master.svg`; actual file is `public/brand/notification-master.svg`.
- **M18.** "Product title 2-line clamp" is dock-card single-line ellipsis; 2-line only on desktop `.fn-dt-product-title`.
- **M19.** `.dl-chip` is h34, not h36–44.

---

## Verdict

**Strong reference intent, but internally inconsistent on the exact layer it claims to govern.** No Blocker; the scale-vs-recipes conflict (M1), enforcement-scope ambiguity (M3), missing Alternatives/Risks (M7), enforcement-claim calibration (M8), token-value divergence (M9), the `/product` width contradiction (M10), the raw-literal rule conflict (M11), and implementation-plan applicability (M14) are the highest-impact fixes. 8 lenses complete.
