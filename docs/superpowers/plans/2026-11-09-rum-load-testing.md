# Load Testing & RUM — Execution Plan

> **Status: OPEN.** Needs live deployment + devices. This plan defines exactly what to measure, how, and the targets. No fabricated numbers.

## Targets (from blueprint, as acceptance criteria)

| Metric | Target |
|---|---|
| Feed visible | < 1.5 s (p75) |
| Next-video startup (good network) | < 500 ms |
| Feed API | p95 < 300 ms |
| Search API | p95 < 500 ms |
| Rebuffer ratio | < 1% of playback sessions |
| Playback failures | < 1% |
| CLS | ≤ 0.1 (p75) |
| INP | ≤ 200 ms (p75) |
| LCP | ≤ 2.5 s (p75) |

Report p50/p75/p95/p99, segmented by device class + network type.

## How to run

1. **Synthetic (repeatable, after deploy):**
   - `npm run test:perf -- --url=https://www.getnayi.com` (existing `scripts/perf-audit.mjs`).
   - Chrome DevTools Network throttling presets: Fast 3G / Slow 4G / Offline; low-end Android emulation (Moto G Power profile).
   - Long-session script (10 min of scrolling) with performance.memory / dropped-frame sampling.
2. **Real-user (RUM):**
   - PostHog `video_first_frame`, `video_rebuffer`, `video_error`, `video_start`, `feed_loaded`, `feed_scroll` are live (web).
   - Add `@vercel/speed-insights` web-vitals events already present; export via PostHog dashboard segmented by `navigator.connection.effectiveType` + device.
   - Compute percentiles in dashboard; track against targets.
3. **Load/API tests:**
   - Use `k6` (or existing script) against `/api/feed` with authenticated + anonymous flows at 50/200/1000 concurrent users; record p95 latency + error rate + Upstash/Vercel function timings. Do not run against prod without a staging project.

## Acceptance

- Close out each target with a screenshot/export of the measurement and the device/network conditions.
- Any failure mode found → file findings with repro steps (same format as the Oct 2026 perf campaign).
