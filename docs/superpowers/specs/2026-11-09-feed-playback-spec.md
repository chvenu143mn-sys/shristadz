# Feed Playback Optimization — Spec (Web)

> Status: **IMPLEMENTED / SUPERSEDED** (verified 2026-11-14). R1–R4 below are shipped in the tree and covered by tests; this spec is retained as the design record. Do NOT re-implement from it — see the implementation map at the bottom.
> Scope: **web app only** (Next.js 15 main app). Mobile feed is greenfield and out of scope here.

## Goal

Close the remaining gap between Getnayi's web feed and TikTok-style smoothness. The
feed already ships: cursor pagination, windowed mounting (|Δ| ≤ 1 video mounted),
IntersectionObserver live-index, HLS dynamic-import + retry, event batching, and
image pre-heat. This spec was the design for: **next-slide source preload**,
**shared, sane HLS/ABR configuration**, and **playback telemetry**.

## Context findings (discovery) — as of spec writing (2026-11-09)

- Feed data: server `loadFeed` → RPC `get_feed_videos_ranked` (cursor `p_cursor_ts`/`p_cursor_id`/`p_cursor_score`); `/api/feed` no-store, per-user rate limit; anon Redis cache 60s.
- Rendering: `FeedSnap` renders ±2 slides; `VideoSlide` mounts `<video>` only when `shouldMountVideo = |index - liveIndex| ≤ 1`.
- `VideoSurface` attaches HLS **only when active**; adjacent (next) slide's `<video>` sat with `preload="none"` and no source → cold start on swipe.
- HLS config was hardcoded per player: feed `{ enableWorker, lowLatencyMode:false, backBufferLength:90 }`, detail `{ lowLatencyMode:true, backBufferLength:10 }`. No `capLevelToPlayerSize`, `startLevel`, `maxBufferLength`, ABR estimate.
- No use of `navigator.connection` (saveData / effectiveType / downlink) anywhere.
- No playback telemetry (first-frame, rebuffer, error) in PostHog analytics.

## Requirements

- **R1 — Next-slide source preload.** The +1 slide preloads its source (HLS attach or MP4 src) while the current video plays, without autoplaying, gated by a network policy. Preload cancels when the slide leaves the window. No double-attach when a preheated video becomes active.
- **R2 — Network-aware gating.** Preload is skipped on Data Saver, `saveData`, `effectiveType` slow-2g/2g, very low downlink (<0.3 Mbps), or when the current video is not playing. **Unknown network (no `navigator.connection`) → never preload** (graceful degradation). The gate also requires the active video to have ≥8s of forward buffer.
- **R3 — Shared HLS config.** One factory (`createHlsConfig`) used by feed and detail players, with conservative ABR/buffer defaults (cap level to player size, -1 start level, bounded forward buffer, smaller back buffer, low default ABR estimate). Existing per-player differences preserved via overrides. **Note:** the detail player (`VideoPlayerClient/parts/PlayerSurface.tsx`) uses a native `<video>` with no hls.js — the shared factory currently serves the feed; there is no detail HLS config to unify.
- **R4 — Playback telemetry.** Emit consent-gated PostHog events via existing `trackEvent`: `video_first_frame` (ms to first frame), `video_rebuffer` (stall ms, accumulated), `video_error` (type/code). No new DB tables, RPCs, or API routes.
- **R5 — No regressions.** Existing behavior preserved: one active player, mute autoplay, transparent error fallback, feed memoization, cursor pagination, event batching. All repo gates must pass (`typecheck`, `lint`, `verify:css`, `verify:illustrations`, `verify:tokens`, `npm test`, `test:visual` with **zero** baseline updates).

## Out of scope (deferred, separate plans)

- Mobile (Expo) feed — greenfield; no video library or feed UI exists yet. (Note: `apps/mobile/` now exists — see the unified-notification-backend plan.)
- Unified `/api/v1/feed` contract, Redis candidate caching — larger programs. (The recommendation engine shipped with `get_feed_videos_ranked`, migration `202611090001`; it is no longer deferred.)
- Bunny library/rendition changes — external config, no evidence of defect.

## Implementation map (verified 2026-11-14 — the spec's R1–R4 are shipped)

- **R1** — `src/features/feednext/components/VideoSurface.tsx` (`preheat` prop; `engagedSrcRef`/`attachedSourceRef` no-double-attach; teardown on leaving window); `src/features/feednext/parts/FeedSnap.tsx` (`preheat={index === liveIndex + 1 && preloadNext}`); tests `VideoSurface.preheat.test.tsx`.
- **R2** — `src/features/feednext/preload/PreloadPolicy.ts` (`shouldPreloadNext`: saveData/Data Saver, slow-2g/2g, downlink ≤0.3 Mbps, not-playing, `sufficientlyBuffered` 8s forward gate); `src/features/feednext/preload/useNetworkQuality.ts`; tests `PreloadPolicy.test.ts`.
- **R3** — `src/lib/hls-config.ts` (`createHlsConfig` defaults: `capLevelToPlayerSize: true`, `startLevel: -1`, `maxBufferLength: 30`, `backBufferLength: 30`, `abrEwmaDefaultEstimate: 500_000`; `hlsConfigForNetwork`); consumed via `src/features/feednext/playback/PlaybackManager.ts`; detail player keeps `{ lowLatencyMode: true, backBufferLength: 10 }` overrides; tests `hls-config.test.ts`.
- **R4** — `src/features/feednext/playback/PlaybackMetrics.ts` (first-frame timing, stall accumulation, 300ms threshold); `VideoSurface.tsx` emits `video_first_frame`/`video_rebuffer`/`video_error` via consent-gated `trackEvent`; tests `VideoSurface.telemetry.test.tsx`.
- **R5** — repo gates unchanged; `test:visual` zero-baseline rule applies.
