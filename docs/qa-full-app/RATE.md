# Rate limiting

Phase 14 — verified by deliberately abusing the endpoints, not by reading the config.

## Login — `VERIFIED`

Defined in `src/lib/rate-limit.ts`:

```ts
LOGIN       = { limit: 5,   windowMs: 60_000 }
LOGIN_HOUR  = { limit: 20,  windowMs: 3_600_000 }
LOGIN_DAY   = { limit: 100, windowMs: 86_400_000 }
```

Enforced in `src/lib/supabase/actions.ts` → `isRateLimited("login", [LOGIN, LOGIN_HOUR, LOGIN_DAY])`
**before** Supabase is called, so a blocked attempt never touches the identity provider.

### Test procedure

Failed sign-ins with a wrong password, submitted from the same IP:

| Batch | Attempts | Outcome |
|---|---|---|
| 1 | 3 spread over several minutes | *Invalid email or password.* each time |
| 2 | 5 rapid (~2.6 s apart) | *Invalid email or password.* each time |
| 3 | 6 rapid | still *Invalid email or password.* |
| 4 | **7 tight (2.2 s spacing, 13.3 s total)** | attempts 1–5 → *Invalid email or password.*; **attempt 6 → `Too many sign-in attempts. Try again later.`** |

The limit fired on the 6th attempt inside a single 60-second bucket, exactly as
`limit: 5` specifies. Earlier batches did not trip it only because their attempts
straddled minute boundaries — the bucket key is `floor(now / 60000) * 60000`.

The message renders in `.au-error` with **`role="alert"`** (one of the F3 fixes), so
it is announced to assistive technology.

**Takeaway**: rate limiting works; it is easy to mis-report as broken if attempts
are not paced inside one bucket.

## Other buckets confirmed present

| Key prefix | Where | Limit |
|---|---|---|
| `search:ip` / `search:ip:hour` | `api/search/route.ts` | minute + hour |
| `categories:ip` | `api/categories/route.ts` | 120/min |
| `proxy:` | `src/middleware.ts:353` | 300 req/min global |
| `signup`, `signup:day` | `src/lib/supabase/actions.ts` | **3/hour, 5/day — same IP** |
| `mfa` (ip + user) | `src/lib/supabase/mfa-actions.ts` | per-IP and per-user |
| `password-change`, `reset`, `oauth-start`, `lifecycle` | `actions.ts` / `account-lifecycle.ts` | — |

`POST /api/categories` was not expected to trip: its limit is 120/min and the probe
sent 24 requests (all 200), which is consistent with the configured limit rather
than a broken limiter.

## Store behaviour — `CONFIRMED`

Dev server log during this pass:

```
[rate-limit] backend: redis-rest
[rate-limit] Upstash unavailable, using in-memory fallback: TimeoutError: …
    at RedisRESTStore.pipeline (src/lib/rate-limit-store.ts:128:23)
    at middleware (src/middleware.ts:353:33)
```

- Normal path: Upstash Redis REST (`RedisRESTStore`), shared across warm instances.
- On a REST timeout: silent fall back to `MemoryStore` — limits still enforce
  **per instance** but not globally. This is already documented in `AGENTS.md`;
  when it appears, check `UPSTASH_REDIS_REST_URL` / `_TOKEN` first, do not treat the
  fallback itself as the bug.

`MemoryStore` is a sliding window over `Map<string, number[]>` with an LRU-ish
`MAX_BUCKETS = 10_000` eviction, and returns `retryAfterMs` so
`rateLimitedResponse()` can send a correct `Retry-After`.

## Practical consequences for this audit

- Sign-in attempts must be paced; a lockout lasts up to 60 s per bucket.
- Signup is **3 per hour / 5 per day per IP** — only two new accounts were created
  in this pass, deliberately leaving headroom.
- The login lockout is IP-keyed, so it does not lock the account itself; the test
  account remained usable for MFA sign-in immediately afterwards.
