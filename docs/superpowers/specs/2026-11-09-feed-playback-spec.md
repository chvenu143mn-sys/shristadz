# Feed Playback Optimization — Spec (Web)

> Status: agreed from the 2026-11-08 Getnayi performance blueprint conversation.
> Scope: **web app only** (Next.js 15 main app). Mobile feed is greenfield and out of scope here.

## Goal

Close the remaining gap between Getnayi's web feed and TikTok-style smoothness. The
feed already ships: cursor pagination, windowed mounting (|Δ| ≤ 1 video mounted),
IntersectionObserver live-index, HLS dynamic-import + retry, event batching, and
image pre-heat. This spec adds the missing pieces: **next-video source preload**,
**shared, sane HLS/ABR configuration**, and **playback telemetry**.

## Context findings (discovery)

- Feed data: server `loadFeed` → RPC `get_feed_videos` (cursor `p_cursor_ts`/`p_cursor_id`); `/api/feed` no-store, per-user rate limit; anon Redis cache 60s.
- Rendering: `FeedSnap` renders ±2 slides; `VideoSlide` mounts `<video>` only when `shouldMountVideo = |index - liveIndex| ≤ 1`.
- `VideoSurface` attaches HLS **only when active**; adjacent (next) slide's `<video>` sits with `preload="none"` and no source → cold start on swipe.
- HLS config is hardcoded per player: feed `{ enableWorker, lowLatencyMode:false, backBufferLength:90 }`, detail `{ lowLatencyMode:true, backBufferLength:10 }`. No `capLevelToPlayerSize`, `startLevel`, `maxBufferLength`, ABR estimate.
- No use of `navigator.connection` (saveData / effectiveType / downlink) anywhere.
- No playback telemetry (first-frame, rebuffer, error) in PostHog analytics.

## Requirements

- **R1 — Next-video preload.** The +1 slide preloads its source (HLS attach or MP4 src) while the current video plays, without autoplaying, gated by a network policy. Preload cancels when the slide leaves the window. No double-attach when a preheated video becomes active.
- **R2 — Network-aware gating.** Preload is skipped on Data Saver, `saveData`, `effectiveType` slow-2g/2g, very low downlink (<0.3 Mbps), or when the current video is not playing.
- **R3 — Shared HLS config.** One factory (`createHlsConfig`) used by feed and detail players, with conservative ABR/buffer defaults (cap level to player size, -1 start level, bounded forward buffer, smaller back buffer, low default ABR estimate). Existing per-player differences preserved via overrides.
- **R4 — Playback telemetry.** Emit consent-gated PostHog events via existing `trackEvent`: `video_first_frame` (ms to first frame), `video_rebuffer` (stall ms, accumulated), `video_error` (type/code). No new DB tables, RPCs, or API routes.
- **R5 — No regressions.** Existing behavior preserved: one active player, mute autoplay, transparent error fallback, feed memoization, cursor pagination, event batching. All repo gates must pass (`typecheck`, `lint`, `verify:css`, `verify:illustrations`, `verify:tokens`, `npm test`, `test:visual` with **zero** baseline updates).

## Out of scope (deferred, separate plans)

- Mobile (Expo) feed — greenfield; no video library or feed UI exists yet.
- Unified `/api/v1/feed` contract, recommendation engine, Redis candidate caching — larger programs.
- Bunny library/rendition changes — external config, no evidence of defect.
