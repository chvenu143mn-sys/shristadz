# Getnayi — Performance Thresholds

Provisional engineering targets from the brief. These are evaluation criteria,
not claims of current performance. Intentional validation errors (400), auth
rejections (401/403), not-found (404) and rate limits (429) are classified as
**expected** and excluded from the unexpected-error budget.

## Pass/fail targets (per critical endpoint, measured independently)

| Metric | Target | Scope |
|---|---:|---|
| Read API p95 | < 500 ms | `/api/deals`, `/api/videos`, `/api/search`, `/api/health`, `/api/comments` |
| Read API p99 | < 1,500 ms | same |
| Write API p95 | < 800 ms | `/api/likes`, `/api/saves`, `/api/comments` POST, `/api/feedback` |
| Write API p99 | < 2,000 ms | same |
| Successful requests | ≥ 99.5% | excluding expected 4xx |
| Unexpected server errors | < 0.5% | 5xx, timeouts, wrong shapes |
| Video startup p95 | < 2,500 ms | metadata + signed URL + manifest first byte (media CDN not load-tested) |
| Sustained DB CPU | < 75% | target; not observable on local stack (see limitations) |
| DB connection utilisation | < 80% | `pg_stat_activity` active / `max_connections` |

## Abort thresholds (hard stop, 10s evaluation delay)

| Signal | Limit |
|---|---:|
| Classified unexpected error rate | < 0.5% |
| p95 request duration | < 3,000 ms |

`config/thresholds.js` encodes these. k6's built-in `http_req_failed` is
deliberately not used as an abort signal because it counts intentional 4xx as
failures; the classified `unexpected_errors` metric is used instead.

## Capacity ladder (planning target, not capacity claim)

| Level | VUs | Enabled by default |
|---|---:|---|
| 1 | 100 | yes |
| 2 | 250 | yes |
| 3 | 500 | yes |
| 4 | 1,000 | yes |
| 5 | 2,500 | no — requires verified generator/environment capacity + authorization |
| 6 | 5,000 | no |
| 7 | 10,000 | no |

## Interpretation rules
- Report first bottleneck, not only final failure.
- Never extrapolate an untested figure as measured.
- Separate client-side (WAN/generator) latency from server-side where possible.
- Document any metric that could not be collected (e.g., Bunny CDN cache-hit
  ratio, managed-Supabase CPU) as an explicit limitation.
