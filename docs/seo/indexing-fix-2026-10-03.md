# GSC "Page with redirect" — root-cause analysis & fix plan (2026-10-03)

## Reported symptom
GSC → Page indexing → **Page with redirect: 4 pages**
(`https://www.getnayi.com/profile`, `http://getnayi.com/`, `https://getnayi.com/`, `http://www.getnayi.com/`)
Plus **Alternate page with proper canonical tag: 2**. Only **2 pages indexed** site-wide.

## Root causes (in severity order)

### RC-1 — Every page claims a canonical that redirects (CRITICAL)
`src/app/layout.tsx` sets `alternates: { canonical: "/" }`. Next.js layout metadata is
**inherited by every route that does not override it**, so live HTML for
`/feed`, `/discover`, `/trending`, `/search`, `/best/*`, `/category/*`, `/login`,
`/signup`, `/forgot-password`, `/activity`, `/upload`, `/saved`, `/settings`,
`/offline`, `/u/*` … all emit:

```
<link rel="canonical" href="https://www.getnayi.com">
```

and `https://www.getnayi.com` itself **307-redirects to `/feed`**.
Google either discards a canonical that redirects or consolidates the entire site
onto a redirecting URL. This is why almost nothing is indexed.

Only 6 pages override it (about, contact, privacy, security, video, u/[username]).

### RC-2 — All 8 `/best/*` SEO landing pages redirect logged-out crawlers to `/login`
`src/lib/flow/state.ts` `PUBLIC_EXACT` / `PUBLIC_PREFIXES` has no `/best/`.
`(main)/layout.tsx` calls `enforceFlow()` → `resolveDestination()` →
`/best/<slug>` → `/login?redirect=%2Fbest%2F…` (verified live: **307**).
`search_all` is granted to `anon`, and the page itself has no auth check, and every
page it links to (`/video/*`, `/product/*`) is already public → the gate is an oversight.

**10 of the 25 sitemap URLs are redirects** (root, `/search`, 8 × `/best/*`).

### RC-3 — Other genuinely public pages are also gated
Verified 307 → `/login` for guests: `/security` (responsible-disclosure page that
self-declares `canonical: "/security"`), `/help`, `/categories`, `/hashtags`,
`/h/<tag>`. All are static/browse content with optional `getCurrentUser()`.

### RC-4 — Sitemap publishes redirecting + test URLs
`src/app/sitemap.ts`:
- bare `SITE_URL` → 307 → `/feed`
- `/search` → 307 → `/discover` (`src/app/(main)/search/page.tsx` is a plain redirect)
- 8 × `/best/*` → 307 → `/login`
- e2e fixtures: `testvideo-*` ×7, `e2e00001-0000-4000-8000-000000000001`,
  `u/e2ebilling179057815705289` — **test rows are PUBLISHED in the production DB**

Google: sitemaps must contain only canonical, indexable, 200-OK URLs.

### RC-5 — `/` → `/feed` is a **307 (temporary)** redirect
Google does not permanently consolidate signals on temporary redirects and will keep
re-crawling, which is exactly what keeps these URLs alive in "Page with redirect".

### RC-6 — `/profile` (and other private routes) stay crawlable
`/profile` is the signed-in user's own profile (`redirect("/login")` when logged out)
with zero SEO value, yet it is not robots-disallowed → permanent member of the report.
Same class: `/activity`, `/alerts`. (robots.ts already blocks `/settings`, `/saved`,
`/upload`, `/profile/edit`.)

### RC-7 — Auth pages are indexable
`/login`, `/signup`, `/forgot-password`, `/reset-password`, `/onboarding`,
`/login/mfa`, `/account/*` emit **no `noindex`** despite the comment in
`src/app/layout.tsx` claiming they opt out individually.

### RC-8 — JSON-LD uses the wrong host
`Organization` / `WebSite` / `SoftwareApplication` `@id`, `url`, `logo` use
`https://getnayi.com` (apex, which redirects) while the canonical host is
`https://www.getnayi.com`.

## What CANNOT be fixed
`http://getnayi.com/`, `http://www.getnayi.com/`, `https://getnayi.com/` **must**
redirect to `https://www.getnayi.com/`. Google will always list them under
"Page with redirect" — that is an informational bucket, not an error, and having
them there is correct. The only fixable one of the original 4 is `/profile`.

## Changes
| # | File | Change |
|---|------|--------|
| 1 | `src/app/layout.tsx` | drop `alternates.canonical: "/"`; JSON-LD host → `https://www.getnayi.com` |
| 2 | `src/lib/flow/state.ts` | make `/best/` public + `/security` (see note below) |
| 3 | `src/app/(auth)/layout.tsx` | **new** — one place that `noindex`es every auth surface |
| 4 | `src/app/sitemap.ts` | drop bare `SITE_URL` and `/search`; filter non-UUID / `e2e` fixtures |
| 5 | `src/app/robots.ts` | disallow `/profile`, `/activity`, `/alerts` |
| 6 | `src/middleware.ts` + `src/app/page.tsx` | `/` → `/feed` becomes **308 permanent** |
| 7 | `feed`, `discover`, `trending`, `best/[slug]`, `category/[id]`, `brand/[id]` | explicit self-canonical |

**Scope note on RC-3.** Only `/best/` (indexing-critical) and `/security` (it
self-declares a canonical, so its metadata contradicts the gate) were made
public. `/h/[tag]` is deliberately gated and
`tests/e2e/onboarding-hashtags-oauth.spec.ts:218` asserts that shipped policy, so
it was left alone. `/help`, `/categories` and `/hashtags` are still gated — they
are not linked from any public page and are not in the sitemap, so they have no
indexing impact. Making them public is an open product decision, not a bug fix.

**Invariant after the fix:** every URL in the sitemap returns 200 and declares its
own canonical.

## Verified
`typecheck` · `lint` (0 errors) · `verify:css` · `verify:illustrations` ·
`verify:tokens` · `test` (66 files / 456 tests) · `test:visual` (12 passed, **zero**
snapshots updated) · `build` in the temp copy · then booted the production build
and curl-confirmed: `/` = **308**, `/feed` `/discover` `/trending` `/best/*`
`/category/*` self-canonical, `/login` `/signup` `/forgot-password` `/onboarding`
= `noindex, nofollow`, robots.txt disallows `/profile` `/activity` `/alerts`,
sitemap = 15 URLs (was 25) with no redirects and no test fixtures.

## Still needed outside the repo
1. Deploy, then GSC → *Validate fix* on the Page-with-redirect report.
2. GSC → Sitemaps → re-submit `https://www.getnayi.com/sitemap.xml`.
3. Delete the PUBLISHED e2e/test rows from the **production** DB and stop e2e
   writes hitting prod (the sitemap filter is a guard, not the cure).
4. Confirm the GSC property is `https://www.getnayi.com` (or a domain property).
5. Optional but highest-leverage: `/` currently has no page — it only 308s to
   `/feed`. A real server-rendered homepage at the domain root would be the single
   biggest indexing win.
