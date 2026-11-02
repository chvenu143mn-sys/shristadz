# COLD START ANALYSIS — Getnayi main app

Status: MEASURED (production, 2026-10-31/11-01). All numbers are real production
measurements taken after the 2026-11-01 deploy of PR #117 (`ed7ef2e6`).

## Summary

The 6.1s first-probe reading reported in the canary decomposes into three
independent, measured components. It is NOT a single "Vercel cold start" number.

| Component | Measured | Method |
|---|---|---|
| Cold function TTFB (post-deploy first hit) | **2.32s** | `curl` TTFB to `/api/health` immediately after deploy |
| Warm function TTFB (steady state) | **0.24–0.36s** | repeated `curl` TTFB |
| Fresh-browser asset transfer | **~407KB / 51 resources** | Playwright fresh profile, `transferSize` sum |
| Repeat-visit transfer (cache hits) | **335 bytes** | same context, reload |
| Warm FCP | **1536ms** | Playwright `paint` entries |
| Warm load event | **1612ms** | `performance.getEntriesByType('navigation')` |
| CLS | **0.0001** | PerformanceObserver layout-shift |

## Proven causes of the 6.1s first probe

1. **Cold server function init: ~2.0–2.3s of TTFB.** Measured directly: the
   first request to a freshly deployed revision had TTFB 2.32s vs 0.24–0.36s
   warm. This is the dominant, addressable piece. `next.config.js` already
   documents the same phenomenon on Settings ("2.45s cold").
2. **Fresh Chromium profile + `networkidle`.** The probe waited for total
   network quiescence and had an empty cache. Fresh-profile transfer is only
   ~407KB, so assets are NOT the dominant term — but the cold edge TLS/DNS and
   the first-ever fetch of every hashed JS/CSS chunk add wall-clock time.
3. **Browser JS execution + hydration.** Warm FCP 1536ms shows ~1.5s of
   client-side work after TTFB; on a cold machine profile this stretches.

## What is NOT the cause

- **Not a CDN asset cache miss mislabeled as a cold start** — repeat visits
  transfer 335 bytes (full cache hit).
- **Not a Supabase region problem** — Supabase (ap-south-1, Mumbai) is
  co-located with Vercel functions (bom1, Mumbai); measured TLS RTT to Supabase
  ~123ms, REST TTFB ~160ms.
- **Not a maze of per-route duplicates** — routes are centralized; warm TTFB
  is consistent 200–260ms across 8 representative routes.

## Remaining cold-start exposure

- Fluid Compute is ENABLED (`resourceConfig.fluid=true`), so idle warm pools
  exist; the measured 2.32s is a post-deploy first-hit (no instance serves the
  new bundle yet). This is inherent to deploying; it does not recur on every
  cold instance thanks to Fluid.
- Middleware runs on every request (maintenance check, rate-limit, session
  refresh, JWKS). Warm, these are cached (30s / failure-cached / 10min JWKS).
  On a cold instance, first request pays 2–4 external round trips before the
  route handler, but this is bounded by the measured 2.32s total.

## Recommendations (in priority order)

1. Keep Fluid Compute enabled (already on; no dashboard change needed).
2. Keep function region `bom1` (matches Supabase `ap-south-1`).
3. Do NOT add keep-alive pings: Fluid already handles idle warm pools; the
   remaining cold cost is post-deploy-first-hit, which a ping cannot remove.
4. Consider compressing the PWA splash PNGs (8 files, 742KB–1.46MB each —
   see FIRST_VISIT_OPTIMIZATION.md) to shrink install/refresh payload.
5. Re-measure after every deploy using the split-methodology described in
   PERFORMANCE_BENCHMARKS.md; never use `networkidle` alone.
