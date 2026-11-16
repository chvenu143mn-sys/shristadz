# Consolidated EGM Review — `docs/uiux-spec/02-screens-inventory.md`

**Review mode:** Consolidated
**Date:** 2026-11-14
**Reviewers:** egm-zoom-out, egm-comprehension, egm-design, egm-structural, egm-style, egm-inventive-catalyst, egm-implementation-readiness
**Standard applied:** zoom-out-standard.md + feature-spec-standard.md + implementation-readiness-standard.md
**Status:** REVIEW COMPLETE (7 of 8 lenses) — **the document's central promise ("rebuild every screen from this file alone") fails** (stale totals, broken citations, one factual contradiction with AGENTS.md).

---

## Findings

### 🟡 Majors

**M1. Stale totals and missing screens: 8 real routes absent (zoom-out).**
Codebase has 74 `page.tsx` files, not 66; under the doc's own counting rule that's 72 real screens + 2 boundaries = 74 surfaces, not 64/66. Missing entirely: `/legal/grievance-policy`, `/auth/profile-setup`, `/brand/manage`, `/brand/dashboard`, `/brand/deals/[id]/analytics`, `/creator/workspace/videos`, `/creator/workspace/analytics`, `/settings/legal/history`. By the doc's own conventions these should be listed or explicitly excused.

**M2. "Grounded in actual files" citations broken/unresolvable (zoom-out).**
- B2: `src/features/search/?` — placeholder despite `SearchNext.tsx` existing.
- B8: `src/features/hashtags-explore/...` — directory does not exist (real code under `src/features/hashtag/`).
- E5: `src/features/profile/ProfilePublic?` — no such file.
- E6/E7: `creator/CreatorPublic*`, `brand/BrandPublic*` — only `.css` files exist; real components are `creator/[id]/CreatorClient.tsx`, `brand/[id]/BrandClient.tsx`.

**M3. Factual contradiction with AGENTS.md: `landing_view` event type (zoom-out).**
The doc says `landing_view` + `getnayi:ab-variant` "still exist / still function". AGENTS.md (authoritative) says these client event types were removed 2026-10-28 — they never reached `interaction_events` (GUID validator + RPC allowlist both dropped them). This is exactly the section meant to prevent re-adding a producer; the stale claim could cause a regression.

**M4. "Rebuild from this file alone" contradicts its own dependencies (comprehension).**
~15 load-bearing references to `AGENTS.md` (responsive composition, no-illustrations rule, SP1 capability rule, TODO-001/010/012/021) with no definition/location/link. A naive reader cannot reconstruct the design constraints.

**M5. Upload screen 3-step claim vs 8-section body unreconciled (comprehension).**
Purpose says "3-step creator video publish"; jump links are Video/Product/Details; body lists 8 numbered sections. Nothing maps sections onto steps.

**M6. Creator setup section garbled; supersede claim contradicts §5 (comprehension).**
E9: "pending theory card" + "Status/often re-designed". E9 says it supersedes `/become-creator`, but §5 says `/become-creator` 302-redirects to `/settings/billing?intent=creator`. Relationship undefined.

**M7. Two screens self-declare not self-contained (comprehension).**
F8 ("stale detail — verify file before redesign") and E10 ("source of truth is file, not this bullet") mean the doc cannot deliver its promise for these screens.

**M8. Undefined project vocabulary (comprehension).**
`AGENTS.md`, TODO ids, SP1/hasCreatorCapability/brand_profile_complete(), "entitlement", "atomic pending columns", "dunning", "watch-gate", "ticket-gated", "own-view", "insight-pill variant", "article zeros", offline "fresh-content pill" — all used without definition or link.

### 🟢 Nits

- **N1.** B2 `?` placeholder; B6–B9, C2, G1–G3, F2, F4–F6, F9–F12, I4–I11, J1–J5 have no file citations (comprehension).
- **N2.** "hates rubber-band in chrome" → likely "hides" (comprehension).
- **N3.** "Instagram/YouTube l icons" stray letter; "stage machine" vs "status machine"; "show G wrapper"; "either links" (comprehension).
- **N4.** Third-party services (GoTrue, ZeptoMail, tus, Bunny, Razorpay, Turnstile, PostHog) unlinked (comprehension).
- **N5.** Totals arithmetic: base "66" asserted, not enumerated; 66 base = 64 screens + 2 boundaries is not derivable from listed groups (comprehension).
- **N6.** `path:aspect` notation never explained; some sections list no slots (comprehension).
- **N7.** Auth group "6 core + 2 verify" vs 11 listed screens — mapping not stated (comprehension).
- **N8.** Stray token "bell" after `ui-sheet-handle`; "Instagram/YouTube l icons" garbled; "deals grid may follow brand tab" underspecified (design).
- **N9.** §1.3 still documents `/admin/*` in PersistentChrome hide list while §5.2 confirms `src/app/admin` is empty — cross-reference the 404 locally (design).
- **N10.** "66 page.tsx" census asserted but never enumerated; boundary double-count (404/500 are not `page.tsx`); "66" appears twice with different meanings (inventive, structural).
- **N11.** B3 "Purpose" states "avoid plain-text service worker caching" — caching concern leaking into a screen spec (inventive).

### 🟡 Majors (design, inventive, implementation-readiness)

- **M11.** No test plan or verification gate despite the "rebuild every screen" goal — no way to prove the rebuild (impl-readiness).
- **M12.** File-boundary inventory incomplete: many screens specify no files; others wildcarded (`search/?`, `hashtags-explore/...`, `ProfilePublic?`, `CreatorPublic*`, `BrandPublic*`) (impl-readiness).
- **M13.** E9/E10/F8 explicit deferrals leave layout decisions to the implementer — zero-decision violation (impl-readiness).
- **M14.** "Rebuild from this file alone" contradicted by its own deferrals (E9/E10/F8) — transform: generate the inventory from route/component enumeration so it is derived, not maintained (inventive).
- **M15.** Ten "must not fix" drift notes codify permanent inconsistency as law (zombie waitlist/weekly/AB machinery) — remove dead producers+consumers together, preserve admin history via read-only views (inventive).
- **M16.** `/` + `/feed` dual-host coupling ("one screen, two hosts") with load-bearing `--sh-navcol` fallback — extract one feed host owning chrome (inventive).
- **M17.** Tablet "SAME system as desktop" yet materially different (no rail, dock products) — transform: collapsing rail via width query (inventive).

- **M9.** Stale core count: claims 66 `page.tsx` → 64/66 surfaces, but a fresh glob finds 74 (missing `/legal/grievance-policy`, `/auth/profile-setup`, `/brand/manage`, `/brand/dashboard`, `/brand/deals/[id]/analytics`, `/creator/workspace/videos`, `/creator/workspace/analytics`, `/settings/legal/history`). Re-enumerate or state the doc is frozen as of 2026-10-20.
- **M10.** Alternatives/Risks absent for a "rebuild" inventory — add an explicit section or justify descriptive-inventory exemption.

---

## Verdict

**The doc fails its own core promise** (missing screens + broken citations + AGENTS.md dependency). The responsive matrix and screen-by-screen layout are mostly reconstructible, but the completeness claim is false (M1/M9), several citations don't resolve (M2), and one factual claim contradicts AGENTS.md (M3). Needs an inventory refresh against the current tree, citation repair, and either inlining or linking AGENTS.md dependencies.
