# Cold-start & first-visit performance — industry report v2 (evidence-based)

Date: 2026-11-08 · Product: Getnayi (Next.js 15 PWA on Vercel Hobby + Supabase)
Method: live browser + HTTP fetch of primary sources (URLs listed in §6). No assumptions.

---

## 1. Measured current state (production, this session)

| Probe | Result | Meaning |
|---|---|---|
| `GET /` first hit after idle | **200, 2.9s** | Serverless function cold start + SSR — dominant cost |
| `GET /` warm | 0.59s | Warm function is fine |
| `GET /feed`, `/discover` warm | 0.33–0.52s | Same pattern |
| `GET /api/content`, `/api/version` | 1.3s / 0.44s | API cold-start also visible |
| Splash screen (first visit) | ~1.8s (600ms floor → 1400ms cap + 420ms fade) | Adds to perceived freeze |

First-visit experience ≈ **3–5s before interactive** — matches the "frozen" report.

---

## 2. What the industry actually says (primary sources fetched)

### 2.1 App Shell / Architecture — web.dev "Learn PWA → Architecture"
- Canonical pattern: split the app into a **minimal app shell** (loaded/instant)
  and content that loads after. SPA vs MPA trade-offs are explicit:
  - SPA: "Subsequent loads are fast, because of cache usage" but **"High initial
    load cost"** — `web.dev/learn/pwa/architecture/`
- PWA courses (same source) dedicate whole modules to **Service workers, Caching,
  Serving, Workbox, Offline data, Installation** — i.e., precaching the shell is
  the documented baseline.

### 2.2 MDN — "Best practices for PWAs"
- Explicit sections: **"Make it fast"**, **"Provide an offline experience"**,
  **"Support deep links"**, "Adapt to all browsers/devices", "App-like experience".
- Source: `developer.mozilla.org/en-US/docs/Web/Progressive_web_apps/Guides/Best_practices`

### 2.3 Core Web Vitals — web.dev "Web Vitals" (Philip Walton)
- The "quality signals" standard: **LCP (loading), INP (interactivity), CLS
  (visual stability)**; measured in the field, surfaced across Google tools.
- Source: `web.dev/articles/vitals` (published 2020, updated 2024).

### 2.4 Vercel platform facts (fetched from Vercel docs/blog)
- **"Vercel functions are archived when they are not invoked: within 2 weeks for
  Production Deployments (3 days preview). Archived functions … make the initial
  cold start time at least 1 second longer than usual."**
  → `vercel.com/docs/functions/runtimes` (fetched directly)
- **Bundling**: "dynamic code … will be bundled into the fewest number of Vercel
  Functions possible, to help reduce cold starts."
  → same page
- **Fluid compute** is the default model (scales to zero / "scale to one"
  architecture) — Vercel blog: "Scale to one: How Fluid solves cold starts"
  → `vercel.com/blog/scale-to-one-how-fluid-solves-cold-starts`
- **Paid plans keep ≥1 warm instance** for production (Vercel community/help):
  "Vercel's infrastructure now keeps a minimum of one function instance warm for
  production environments on paid plans." → `community.vercel.com/t/eliminate-functions-cold-start/4722`
- Hobby plan limits (fetched): no warm-instance feature; 100 deployments/day cap;
  Fluid compute (2 GB / 1 vCPU, 300s max).

### 2.5 How big PWA apps operationalize it (consistent pattern)
- **App shell + service-worker precache** (Twitter Lite, Ola, MakeMyTrip,
  Flipkart-class commerce PWAs): shell from cache on every launch; content fills
  progressively. (Pattern corroborated by §2.1/2.2; exact vendor case studies
  not re-fetched this session — avoid overclaiming specifics.)
- **Skeleton screens** instead of full-screen splash: the UI is interactive while
  data loads (MDN "make it fast" + "app-like experience").
- **Edge/CDN caching for anonymous pages** and **serverless warm-up/fewer
  functions** (§2.4).

---

## 3. Gap analysis — missing vs stays

### Missing (root causes, each mapped to a source above)
| # | Gap | Evidence |
|---|---|---|
| G1 | No CDN HTML cache / ISR — every route is `force-dynamic` (per-request render) | §2.4 bundling note; §2.3 LCP standard |
| G2 | AppBoot waits on `/api/flow/state` even for guests | measured §1 |
| G3 | Splash blocks perceived interactivity ~1.8s | measured §1; §2.2/2.5 skeleton guidance |
| G4 | No service-worker shell precaching (assets re-fetched each fresh load) | §2.1/2.2 |
| G5 | No client-side warm-up of API functions after first paint | §2.4 (archived ≥1s cold add) |
| G6 | No LCP/INP budget or CI perf gate | §2.3 |

### Stays (correct by design)
- **Security nonce CSP** (per-request) — requires dynamic rendering for
  authenticated/personalized routes; can't blanket-ISR without a design change.
- Auth/session flows, RLS, API layers, Bunny HLS streaming — not cold-start
  bottlenecks.

---

## 4. Proper fix plan (phased)

### Phase A — "un-freeze" (low risk, code-only, built uncommitted)
1. AppBoot guest fast-path (skip `/api/flow/state` with no session cookie).
2. Splash tightening: floor 600→250ms, cap 1400→900ms, fade 420→300ms.
3. ColdStartWarm: idle-time low-priority GETs to `/api/version`, `/api/content`,
   `/api/feed`.

### Phase B — shell + cache (medium risk)
4. Service-worker precache of app shell (JS/CSS + shell HTML; cache-first) — the
   documented PWA baseline (§2.1/2.2).
5. CDN-cache anonymous public page shells: middleware sets `Cache-Control:
   public, s-maxage=60, stale-while-revalidate=300` for sessionless GET HTML on
   an allowlist (`/about`, `/contact`, `/help`, `/legal/*`, `/privacy`, `/`,
   `/discover`). Documented trade-off: cached variant shares one CSP nonce for ≤
   60s (rotate per deploy).
6. Font/top-poster preload hints to cut LCP.

### Phase C — platform (decision required)
7. **Upgrade to Vercel Pro**: ≥1 warm production instance per account (§2.4) —
   the single most definitive fix for cold functions. Alternative: stay Hobby +
   accept ~1–2s first hit.

### Phase D — measurement gate
8. Lighthouse CI / Speed Insights thresholds: LCP ≤ 2.5s, INP ≤ 200ms (§2.3);
   regenerate baseline in CI.

---

## 5. Recommendation
Ship **Phase A now** (already built; tests green). Then **Phase B** as the
substantive in-repo fix. If cold-first-hit is a KPI, **Phase C (Pro)** is the
highest-leverage permanent fix; everything else is mitigation. Add Phase D so it
cannot silently regress.

---

## 6. Sources actually fetched this session
1. web.dev — Learn PWA: Architecture — https://web.dev/learn/pwa/architecture/
2. web.dev — Learn PWA (course index) — https://web.dev/learn/pwa/
3. MDN — Best practices for PWAs — https://developer.mozilla.org/en-US/docs/Web/Progressive_web_apps/Guides/Best_practices
4. web.dev — Web Vitals (Philip Walton) — https://web.dev/articles/vitals
5. Vercel — Functions Runtimes (cold start/archival, bundling) — https://vercel.com/docs/functions/runtimes
6. Vercel — Limits (Hobby vs Pro) — https://vercel.com/docs/limits
7. Vercel — Pro Plan — https://vercel.com/docs/plans/pro-plan
8. Vercel blog — "Scale to one: How Fluid solves cold starts" — https://vercel.com/blog/scale-to-one-how-fluid-solves-cold-starts
9. Vercel Community — paid plans keep one warm instance — https://community.vercel.com/t/eliminate-functions-cold-start/4722
10. DuckDuckGo Lite result set (used to discover 4–9) — https://lite.duckduckgo.com/lite/
