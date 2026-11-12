# Stage 1 — Performance, Thermal & Media Engineering Plan (design, not yet implemented)

Audit-only proposals; implementation in Stages 3–4 after approval and measurements.

## Video playback engine (expo-video)
- **Single player system**: expo-video only. Do not add Bunny native SDK unless measurements show insufficiency (avoid two competing players).
- Centralized playback controller ported from web `PlaybackManager` policy:
  - One active video, one next-video preload, preview players outside window.
  - Release players on unmount/window exit; pause on background; no simultaneous sessions.
  - HLS renditions via native player; adaptive quality selection.
  - Recovery: controlled retries with exponential backoff; no aggressive repeat retries.
- No full-video preload; preload = start/prime only.

## Buffering & cache (starting values, to be measured)
- Forward buffer 5–10s; minimum playback buffer 1–2s.
- Next-video preload: one, gated by network + buffer readiness.
- Persistent cache: evaluate 200–300MB LRU with eviction + storage-pressure handling; do NOT auto-cache every video.

## Network adaptation
- Signals: measured throughput, playback buffer, failed segments, network transitions, Data Saver, mobile-data status.
- Behavior on deterioration: stop optional preload → reduce initial quality → prioritize current playback; resume gradually.

## Thermal management
- Native module (Stage 4): expose Android `PowerManager.getThermalHeadroom`-style callbacks via the Expo module interface; callback-driven (no JS polling).
- Adaptive matrix:
  - NORMAL: standard playback/preload
  - LIGHT: reduce speculative preload
  - MODERATE: stop background processing; reduce optional animations
  - SEVERE: disable speculative work; reduce nonessential rendering; avoid unnecessary media activity
  - CRITICAL: stability first; stop nonessential media; respect OS restrictions
- Never override Android thermal management; no artificial universal thresholds.

## RN performance
- Keep FlatList tuning (stable keys, small windows), isolated playback state, no playback-clock renders, bounded players.
- 🔬 Measure on device before finalizing: cold start, first frame, startup latency, rebuffer, dropped frames, memory/CPU/battery/network, CDN traffic, thermal, crash rate (15/30/60-min sessions; device tiers).

## Acceptance targets (initial)
Feed first render <1.5s · next-video <500ms (good network) · feed API p95 <300ms · playback failure/rebuffer <1% · ~60 FPS · no uncontrolled memory growth · no unintended background playback · crash-free >99.5%.
