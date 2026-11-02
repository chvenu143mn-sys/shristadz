# PERFORMANCE BENCHMARKS — Getnayi production

Baseline recorded 2026-11-01 (after PR #117 deploy, `ed7ef2e6`). All numbers
are production measurements. **Methodology:** separate cold vs warm vs fresh
vs cached; never `networkidle` alone; report median/p75 where sample sizes
allow.

## Route TTFB (warm, 3 runs each, median)

| Route | Median | Min | Max |
|---|---|---|---|
| `/` | 260ms | 252 | 282 |
| `/feed` | 235ms | 224 | 235 |
| `/discover` | 258ms | 250 | 317 |
| `/search` | 212ms | 202 | 217 |
| `/saved` | 212ms | 202 | 232 |
| `/legal/privacy` | 203ms | 188 | 233 |
| `/api/health` | 259ms | 246 | 287 |
| `/api/me` | 229ms | 229 | 241 |

## Cold vs warm (function TTFB)

| Condition | TTFB |
|---|---|
| First request after deploy (cold) | **2.32s** |
| Subsequent (warm) | 0.24–0.36s |

## Core Web Vitals (warm, Chromium, production)

| Metric | Value |
|---|---|
| FCP | 1536ms |
| Load event | 1612ms |
| CLS (observed) | 0.0001 |
| Console errors | 0 |

## Asset transfer

| Scenario | Transfer |
|---|---|
| Fresh profile | ~407KB (51 resources: 328KB JS, 64KB CSS, 14KB fetch) |
| Repeat visit | 335 bytes (all cache hits) |

## Supabase / DB latency

- TLS connect: ~123ms; REST TTFB: ~160ms (co-located Mumbai).

## How to re-run

```bash
# 1. Function TTFB cold/warm (after a deploy):
curl -s -o NUL -w "ttfb=%{time_starttransfer}s`n" https://www.getnayi.com/api/health
# repeat 3x for warm

# 2. Route TTFB probe:
node .agents/scripts/route-ttfb.mjs   # (or the temp probe equivalent)

# 3. Browser CWV + asset audit (Playwright, repo-pinned 1.63.0):
#    fresh profile + repeat profile; capture paint/layout-shift entries.
```

## Verdict

- Cold 6.1s first probe: explained (cold TTFB 2.32s + fresh profile + JS
  hydration; NOT a CDN mislabel, NOT a region problem).
- Warm first visit ~1.6s / FCP 1.54s — good, in range of the pre-existing
  operational baseline (175–898ms render probes were page-render-only, not
  full browser load).
- No warm regression observed across 8 representative routes.
