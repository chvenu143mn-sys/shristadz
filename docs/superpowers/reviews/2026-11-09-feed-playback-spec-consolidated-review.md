# Consolidated EGM Review — `2026-11-09-feed-playback-spec.md`

**Review mode:** Consolidated (uninterrupted, 5-stage rubric)
**Date:** 2026-11-14
**Reviewers (fresh context, read-only):** egm-zoom-out, egm-inventive-catalyst, egm-comprehension, egm-design, egm-structural, egm-style, egm-implementation-readiness, egm-codebase-details
**Standard applied:** feature-spec-standard.md (stages 5–8), implementation-readiness-standard.md (stage 9)
**Semantic split:** no `## Detailed Implementation Plan` boundary found → FeatureRange = 1..End, DetailedRange = N/A (full-doc review)
**Status:** REVIEW COMPLETE — spec does not pass the standard as written (3 Blockers); the spec is superseded — R1–R4 already implemented. See summary.

---

## Consolidated Findings (deduplicated, priority-ordered)

### 🔴 Blockers

**B1. Missing mandatory "Alternatives Considered" section.**
The feature-spec standard fails any spec that proposes a single path without documenting rejected alternatives. This spec proposes one bundle (next-slide preload + shared HLS factory + telemetry) with no rejected-options analysis anywhere. Reviewers specifically noted the absence of: preload via `preload="metadata/auto"` vs. JS HLS attach; manifest-only fetch vs. segment prefetch; keeping per-player configs vs. one factory; a service-worker cache; bundling Bunny's player vs. a hand-rolled factory; server-side vs. client-side telemetry. *Affected: whole document. Fix: add an Alternatives section with concrete rejection rationales.*

**B2. Missing mandatory "Risks & Mitigations" section.**
The standard requires explicit failure modes, security implications, scalability limits, and mitigations. The spec has none, yet the feature carries material unaddressed risk: preload egress cost on metered connections (Bunny CDN), HLS reconfiguration silently changing playback behavior under network variance, telemetry volume, `navigator.connection` absence, and preload/active-player bandwidth contention. R5's "no regressions" is asserted, not mitigated. *Affected: whole document. Fix: add a Risks & Mitigations section.*

**B3. The spec's core premise is superseded — R1–R4 are already implemented (codebase-details + zoom-out respin).**
Verified against the tree: `VideoSurface.tsx` has the `preheat` prop + no-double-attach (`engagedSrcRef`/`attachedSourceRef`) + teardown on slide leaving; `FeedSnap.tsx` passes `preheat={index === liveIndex + 1 && preloadNext}`; `preload/PreloadPolicy.ts` (`shouldPreloadNext`) + `useNetworkQuality.ts` implement exactly the R2 thresholds (saveData/Data Saver, slow-2g/2g, downlink ≤0.3 Mbps, not-playing, plus `sufficientlyBuffered` 8s forward gate); `src/lib/hls-config.ts` ships `createHlsConfig` with the exact R3 defaults (capLevelToPlayerSize, startLevel −1, bounded forward buffer, `abrEwmaDefaultEstimate 500000`), consumed by both players via `playback/PlaybackManager.ts` (detail player keeps `{lowLatencyMode:true, backBufferLength:10}` overrides); `VideoSurface.tsx` emits `video_first_frame`/`video_rebuffer`/`video_error` via consent-gated `trackEvent`. The "Context findings (discovery)" section (lines 18–21) is factually false as a current description. **The document should be marked implemented/superseded or archived before being treated as pending work.** (Also: `loadFeed` now calls `get_feed_videos_ranked` with a `ts|id|score` cursor — the named `get_feed_videos`/two-param cursor is stale; the recommendation engine that the spec lists as deferred shipped in migration `202611090001` the same day.) R3 note (zoom-out respin): the detail player (`VideoPlayerClient/parts/PlayerSurface.tsx`) currently uses a native `<video>` with no hls.js, so the "feed and detail players" premise is only half-true — the shared factory serves the feed; there is no detail HLS config to unify.

---

### 🟡 Majors

**M1. Preload mechanism is under-specified at exactly the point where the bandwidth trade-off lives (R1/R2).**
"HLS attach or MP4 src" conflates manifest fetch (warm, but still cold first-frame), full HLS load with autoStartLoad (full download of next video), and bounded segment prefetch (warm first-frame at low byte cost). The network gate in R2 exists precisely to bound this cost, but the spec never says which behavior is meant. The R1/VideoSurface contradiction also stands: context says HLS attaches only when active, yet R1 requires preload while the next slide is inactive — the spec never reconciles these. Propose: define preload as manifest fetch + bounded low-level segment prefetch (e.g., segment 0 at minimum rendition via startLevel capping), and state the attach/preheat reconciliation explicitly ("preheat" ≠ "play").

**M2. Telemetry is not wired to a decision loop — no baselines, thresholds, or acceptance criteria (R4 vs. Goal/R5).**
No quantified target (swipe-to-first-frame time, rebuffer ratio, preload hit-rate), no before/after comparison, no definition of `video_first_frame` (which hls.js/paint event?), rebuffer accumulation window, or error type/code taxonomy. R5 only guards regressions, not improvement. Fix: phase the rollout — ship telemetry first, capture baseline, then ship preload + shared config under a flag, and add one preload efficacy metric.

**M3. Preload/cancel churn under rapid swiping is unhandled (R1/R2).**
"Cancel when the slide leaves the window" is undefined: what is "the window" (viewport vs. |Δ|≤1 mount window), what does cancellation do concretely (destroy HLS instance? clear src? abort fetch?), and what about back-swipe / −1 slide (unstated, remains cold)? Rapid multi-slide swipes cause preload-then-cancel cycles including hls.js instance churn and CPU contention. Fix: debounce preload after fling, abort in-flight cleanly (AbortController / hls.destroy()), define −1 behavior explicitly.

**M4. `navigator.connection` has no fallback for Safari/Firefox (R2).**
`saveData/effectiveType/downlink` are Chromium-only; unknown browsers are undefined. Either default to skip-preload (graceful degradation, declared cost) or define a proxy signal. Also "Data Saver" vs. `saveData` are the same condition listed twice; "current video not playing" vs. "currently/buffering" is ambiguous.

**M5. Shared HLS factory is a unification in name only (R3).**
Feed (short-form, swipe-driven, backBufferLength 90, no LL) and detail (long-form, scrub-heavy, lowLatencyMode true, backBufferLength 10) are genuinely different intents. A single factory with "conservative defaults" + overrides is a lowest-common-denominator that neither player truly uses, and it silently canonizes the questionable `lowLatencyMode: true` on the detail player. Fix: parameterize by playback intent (two named profiles from shared primitives), or at minimum publish an explicit feed vs. detail effective-config table and state what actually changes for each player.

**M6. No test/verification strategy for the new behavior (R5).**
R5 names repo gates (`test:visual` zero-baseline etc.), but those cannot exercise preload gating, network-condition switching, or telemetry emission. No unit/e2e/throttled-emulation plan exists. The zero-baseline constraint is necessary but not sufficient. *Fix: add unit tests for the network gate, e2e with throttled emulation, and PostHog event assertions.*

**M7. R3's "smaller back buffer" is a behavior change presented as config hygiene.**
Moving feed from backBufferLength 90 to "smaller" alters real playback behavior (backward-seek, memory, ABR decisions consulting buffer depth). R5's visual gate cannot catch this. The spec gives no rationale for the new numbers. *Fix: state the reason (memory) and confirm feed has no scrub-back UX; or keep feed's existing value as its profile default.*

**M8. Threshold magic numbers are asserted without justification or revisit path (R2).**
`<0.3 Mbps`, slow-2g/2g, saveData are plausible but presented as given; R4 telemetry should be the loop to tune them. Mark as provisional with a revisit point.

**M9. "Next-video" is a colliding, ambiguous term.**
It reads like the `next-video` npm package; the intended meaning is "adjacent-slide source preload." Terminology should be unambiguous (rename to "adjacent-slide source preload"), and "+1 slide" direction semantics defined.

---

### 🟢 Nits

- **N1.** MP4 vs. HLS branch selection rule is undefined (R1) — when is a feed item MP4?
- **N2.** Event semantics for replays and batched telemetry undefined (R4) — dedup/one-shot rules.
- **N3.** "anon Redis cache 60s" unexplained; how it coexists with no-store/rate-limited `/api/feed` unclear.
- **N4.** Referenced systems not linked (Bunny, PostHog, Expo, hls.js) — fine for familiar readers, weak for fresh ones.
- **N5.** Provenance invisible: "Status: agreed from the 2026-11-08 blueprint conversation" — no artifact/link.
- **N6.** "anonym Redis cache" typo; "in anonymous" wording.
- **N7.** No success metric beyond gates (no target for smoothness improvement).

---

## Reviewer Coverage & Traceability

| Stage / Lens | Reviewer | Status | Key contribution |
|---|---|---|---|
| 5 Initial Zoom Out | egm-zoom-out | ✅ (consolidated + respin) | M1, M4, M8, B3 (R3 detail-player note) |
| 5 Inventive Catalyst | egm-inventive-catalyst | ✅ | M1, M2, M3, M5, M7, M9 |
| 6 Comprehension | egm-comprehension | ✅ | M1, M2, M3, M4, M9, N3–N5 |
| 7 Critic | egm-design | ✅ | B1, B2, M2, M5, M6 |
| 7 Structural | egm-structural | ✅ | B1, B2, M5, M7, N1 |
| 7 Style | egm-style | ✅ | B1, B2, M3, M9, N6 |
| 9 Implementation readiness | egm-implementation-readiness | ✅ | B1, B2, M6, M1 (stale-premise check) |
| 9 Codebase details | egm-codebase-details | ✅ | B3 |

---

## Important Observation (from Implementation Readiness reviewer)

The spec's premise appears **stale**: R1–R4 are largely already implemented in the tree (`src/lib/hls-config.ts`, `src/features/feednext/preload/*`, `src/features/feednext/playback/*`, `VideoSurface.tsx`, `FeedSnap.tsx`, detail player). If this is accurate, the spec should either be marked superseded or rewritten as a delta spec anchored to existing modules — see the separate codebase-details review when it lands.

---

## Verdict

**Spec is not passable as written** (2 Blockers on mandatory standard sections, 9 Majors). The direction is sound and scoping is disciplined; the fixes are structural (add Alternatives + Risks sections) plus precision work on preload semantics, telemetry contract, and per-player HLS profiles. No fundamental law forces any finding — all are resolvable without changing the approved direction.
