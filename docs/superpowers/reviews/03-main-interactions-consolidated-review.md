# Consolidated EGM Review — `docs/uiux-spec/03-main-interactions.md`

**Review mode:** Consolidated
**Date:** 2026-11-14
**Reviewers:** egm-comprehension, egm-zoom-out, egm-design, egm-structural, egm-style, egm-inventive-catalyst, egm-implementation-readiness, egm-codebase-details
**Standard applied:** zoom-out-standard.md + feature-spec-standard.md + implementation-readiness-standard.md
**Status:** REVIEW COMPLETE (8 of 8 lenses) — 3 Blockers, 28 Majors total.

---

## Findings

### 🔴 Blockers

**B1. Doc-vs-code self-contradiction on "Saved" duplication (comprehension).**
§1.1 lists the duplicate Saved affordance as a **SideNav** item (#4) + footer link (#7); §29 note #5 attributes it to `BottomNav.tsx:56,84-89`. The reader cannot tell which nav renders it or which component owns it.

**B2. Two competing anonymous-gate mechanisms for "Following" tab (comprehension).**
§2 header says anonymous `?tab=following` triggers a **server redirect** to `/login?redirect=/feed?tab=following`; §2.1 row 2 says anonymous tapping may reveal an **AuthSheet** (client-side). Never reconciled.

**B3. "View analytics" destination not reconstructible (comprehension).**
§16.1: "opens analytics overview → `/settings/media/[id]/analytics` for selected video context / analytics hub" — two destinations + unresolved gate note; §21.7 shows per-video analytics is Pro-gated. No defined target for a non-video profile.

### 🟡 Majors

- **M1.** Bunny undefined infrastructure (no definition/link) — "streams to Bunny via tus" opaque (comprehension).
- **M2.** PostHog/Clarity never introduced ("first-party imagery" opaque) (comprehension).
- **M3.** Razorpay never introduced (comprehension).
- **M4.** Deal-composer field order explicitly deferred ("exact full order in code") — violates the doc's own "implement every click" claim (comprehension).
- **M5.** Upload caption hashtag auto-split unresolved ("auto-split on space/enter? per code ⚠"), 100-tag cap behavior undefined (comprehension).
- **M6.** "Continue as guest ⟨mode⟩" condition undefined (comprehension).
- **M7.** Multiple ⚠-marked destinations/behaviors unresolved: CreatorBlock `/creator/<userId>` vs `/u/<username>`, profile-completion card items, session-replay switch gating, "copy secret + QR?" (comprehension).

### 🟢 Nits

- **N1.** "expands/rests" typo; "Fresh drop tan" → likely "tab"; "filtered under ₹<price>" placeholder; "max 600?" vs table mismatch (comprehension).
- **N2.** VAPID/RPC/GUID acronyms unexpanded (comprehension).
- **N3.** "media" row clickability unresolved; ⚠ legend overloaded; "vermillion" misspelled (comprehension).
- **N4.** Plan tiers not enumerated in one place (Elite/PRO/GOLD/Creator Silver) (comprehension).
- **N5.** Quota-exceeded behavior on upload Submit not defined (workspace §23.2 cross-ref insufficient) (comprehension).
- **N6.** "flow gate" undefined (comprehension).
- **N7.** §2.7 files cite `src/lib/shareTargets.tsx`; actual file is `src/components/ShareSheet/lib/shareTargets.tsx` (zoom-out).
- **N8.** "Wizzard" typo; §27 corrupted fragments ("[target pulses]", "staub", "feed share slate", "CREATE AUTH GROUP") (zoom-out).
- **N9.** §24 pricing drift (Get <plan> → `/settings` instead of `/settings/billing`) documented but left unfixed (zoom-out).
- **N10.** §2.4 r5 wrong cross-ref ("§21.8 Pro-locked page" — actually §21.7 r5); `⟨anon⟩` used ~10× but never defined; "Toasts (§0.2)" subsection doesn't exist; "12px button" ambiguous; "subs creates" / "Marked PENDING as permanent after 30d" garbled; column headers deviate from legend; "CREATE AUTH GROUP" stray word; analytics gate inconsistent between §2.4 (`⟨own⟩`) and §16.1 (capability+plan) (style).
- **N11.** §2.12 keyboard shortcuts lack input-focus guard (e.g., `m`/space while typing in composer/search); `/category/[id]` param semantics unnamed (slug vs id); BottomNav hide list omits `/video/[id]/comments`; `static.css`/`bestQueries.ts` file refs mislead (structural).
- **N12.** §27 typos unique to the tree: "Save Video ⚠staub", "back to feed share slate", "submit max 600?" conflicting with §2.8's no-cap details step; "Wizzard" misspelled twice (style, structural).
- **N13.** `sessionStorage` email-code cooldown is user-clearable — resend spam possible; enforce interval server-side (inventive).
- **N14.** COPY location inconsistent (`scripts/lib/copy.ts` vs `src/lib/copy.ts`); "Get <plan>" → `/settings` drift still diverges across table/click-tree/drift note (impl-readiness).

### 🟡 Majors (inventive, implementation-readiness, codebase-details)

- **M24.** Dead-affordance acceptance: Save Video / Not Interested / copyright "proof upload" end in a toast or hang — gate the affordance until backend exists, or record intent and replay (inventive).
- **M25.** PullToRefresh banned on feed while sole freshness affordance (`fn-fresh-pill`) has an unpinned trigger — server publishes a content-version token; client reveals pill only on drift (inventive).
- **M26.** "After auth, resolver returns user to exact video/sheet state" cannot be kept: `?redirect=` carries only origin+query, not sheet state — encode intent as allow-listed modal-state key (inventive).
- **M27.** "N store clicks" social proof incremented purely client-side with no fraud control — server-side dedupe per session/device/IP with minimum engagement gate (inventive).
- **M28.** ~8 unpinned design decisions: `fn-fresh-pill` trigger, CreatorBlock destination, AuthSheet 7 intents copy, profile-completion list, analytics gate combo, PostDealSheet 6 fields, 11 preference toggles, Razorpay black box (no API contracts) — all left to implementer (impl-readiness).
- **M29.** No verification/acceptance plan: no mapping of interactions to tests or visual baselines — no definition of done (impl-readiness).
- **M30.** `StuckUserDetector` does not exist anywhere — the described idle-stuck overlay is absent from code (Blocker-grade false statement) (codebase-details).
- **M31.** `Saved` listed as SideNav item + BottomNav tab 4, but `NAV_ITEMS` has no Saved item — renders once as foot link; drift note #5 itself is wrong (codebase-details).
- **M32.** `POST /api/me/email` does not exist — actual endpoint is `POST /api/auth/change-email`; `CreatorWorkspaceClient.tsx` doesn't exist (StudioShell/StudioOverview/...); `HIDE_ON` lives in `navigation.ts`, not PersistentChrome.tsx (codebase-details).

### 🟡 Majors (zoom-out)

- **M8.** Self-contradictory authority: ~15 unresolved inline conditional ⚠ markers + repeated "code wins"/"kept as code truth"/"exact order in code" deferrals mean the doc cannot stand alone as an implementation source; it's an annotated index requiring code reads in every section.
- **M9.** Same interaction graph encoded three times (per-screen tables, §27 trees, §28 index) with 12 drift notes — a three-source truth guarantees divergence; keep one canonical representation.
- **M10.** Dead-end UI codified as implementable: toast-only stubs (Save Video, Not Interested), fake "proof upload" button, unreviewed-seller "Visit" button — should be explicitly blocked/omitted to avoid wiring backend-less controls.
- **M11.** §1.2 stale reference: BottomNav-hiding rule still lists `/admin/**` as a main-app route, but the admin app is a separate project and main-app `/admin*` routes were removed.

---

## Verdict

**Interaction detail is rich, but the doc cannot deliver "implement every click from this file alone"** — 3 Blockers on self-contradictions and undefined destinations, plus Majors where behavior is deferred to code (M8), the graph is triplicated (M9), dead-end UI is codified (M10), and a stale admin-route reference survives (M11). Needs reconciliation of the contradictions and either resolution or explicit deferral of the ⚠-marked items.
