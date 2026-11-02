# FIRST VISIT OPTIMIZATION — Getnayi main app

Measured on production (2026-11-01). Warm steady-state first visit: **~1.6s
load / 1.54s FCP**, TTFB 200–260ms. Cold (post-deploy) first visit: ~6.1s
total, of which ~2.3s is function warm-up.

## What the first visit actually downloads

Fresh Chromium profile, `https://getnayi.com` → `https://www.getnayi.com/`:

| Type | Count | Transfer |
|---|---|---|
| scripts | 31 | 328KB |
| css (link) | 8 | 64KB |
| fetch (RSC/API) | 12 | 14KB |
| **Total** | **51** | **~407KB** |

Repeat visit (same context): **335 bytes** transferred — hashed static assets
are fully cached (`/_next/static/...` immutable). Good.

## Findings

1. **HTML has `Cache-Control: private, no-cache, no-store`** on `/` and
   `/feed` — correct for a personalized feed, but it means no CDN edge cache
   for the shell. This is intentional (auth-gated RSC). Not changed.
2. **Root and feed are `force-dynamic`** (`src/app/page.tsx:5`,
   `src/app/feed/page.tsx:13`). The whole page re-renders server-side per
   request. Measured warm render cost is small (TTFB 235–260ms), so no change
   is warranted for the shell; the cost is dominated by function warm-up, not
   by render time.
3. **PWA splash assets are large (scanner finding, traffic-independent):**

   | File | Size |
   |---|---|
   | `public/splash/2048x2732.png` | 1.46 MB |
   | `public/splash/1320x2868.png` | 965 KB |
   | `public/splash/1290x2796.png` | 933 KB |
   | `public/splash/1284x2778.png` | 912 KB |
   | `public/splash/1242x2688.png` | 871 KB |
   | `public/splash/1179x2556.png` | 800 KB |
   | `public/splash/1170x2532.png` | 802 KB |
   | `public/splash/1125x2436.png` | 742 KB |

   ~6.9MB total, all PNG. These are used by the PWA install/splash path; they
   do not load on normal web visits, but they bloat the install payload and
   any offline/asset-preload path. Recommend converting to WebP/AVIF or
   compressing (e.g. ~200–400KB each) — a clear, low-risk win if the PWA
   splash flow is exercised (AGENTS.md: splash masters are pinned assets; any
   regeneration must preserve their design).

4. **Client JS is lean** — 328KB script transfer, hls.js is dynamic-imported
   (not in the initial bundle for the feed shell), posthog is client-gated by
   consent. No over-eager preloads seen in the trace.

## Recommendations

- Compress/convert the 8 splash PNGs (biggest single asset win, ~5MB).
- Keep `force-dynamic` on feed/root (auth-correct); do NOT dangerously cache
  personalized HTML.
- Keep `staleTimes.dynamic: 15` (already set) for repeat navigation.
- No image tag work needed on the feed shell: images load lazily in the video
  stage; no LCP image above the fold was flagged.
