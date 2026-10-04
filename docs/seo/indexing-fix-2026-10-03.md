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
*(Superseded 2026-10-04: `/` now renders the feed itself, so there is no redirect
at all — see "Homepage at `/`" at the end of this document.)*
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
5. ~~Optional but highest-leverage: `/` currently has no page~~ — **DONE 2026-10-04**,
   see "Homepage at `/`" below.

## Homepage at `/` (2026-10-04)

`/` no longer redirects: it **renders the feed itself**, making the domain root an
indexable, self-canonical page. This matches the intent already written into
`src/middleware.ts` ("the domain root IS the feed") — it was previously only ever
implemented as a redirect.

| File | Change |
|------|--------|
| `src/middleware.ts` | drop the `/` → `/feed` 308; `/` falls through to the normal `NextResponse.next()` path |
| `src/app/page.tsx` | render `FeedPage`, `canonical: "/"`, `robots: index` |
| `src/app/feed/page.tsx` | `canonical` `/feed` → `/` (consolidates rather than duplicating) |
| `src/app/sitemap.ts` | list `/` (was `/feed`) |
| `src/hooks/useStuckDetection.ts` | `SILENT_PATHS` gains `"/"` for parity with `/feed` |

**Two traps deliberately avoided:**

1. **Onboarding bypass.** `/feed` is gated by `src/app/feed/layout.tsx`, which
   applies `enforceFlow()`; a root page outside that segment would not inherit it.
   `src/app/page.tsx` therefore calls `enforceFlow("/")` itself — without this a
   half-onboarded user could reach the feed from the root.
2. **Redirect loop.** Browsers cache 308 hard, so old clients still hold
   `/` → `/feed`. Adding the reverse `/feed` → `/` would loop them forever. So
   `/feed` keeps rendering the same feed (canonicalising to `/`) instead of
   redirecting — old cached clients land on working content either way.

Note: `/` is indexable while the feed currently holds **0 published videos**
(the fixture wipe), so the root serves the SSR heading/description plus an empty
list until real content exists.

---

# Sitemap "could not be read" → fixed (2026-10-04)

## Reported symptom
GSC → Sitemaps → `https://www.getnayi.com/sitemap.xml`:
**"Couldn't fetch"** → then **"Sitemap could not be read"**, `Discovered pages 0`.

## Ruled out first (root cause before fix)
Every server-side hypothesis was tested and cleared, so none of them was "the bug":

| Hypothesis | Evidence | Verdict |
|---|---|---|
| Non-200 / wrong content type | 12× fetch as Googlebot: **12/12 → 200**, `application/xml`, 0.2–1.2s | clear |
| Intermittent 5xx / timeout | 12 consecutive fetches, all 2219 B, none failed | clear |
| Broken gzip/brotli | identity + gzip + br all decode to the **identical** 2219 B XML | clear |
| robots.txt blocking | `200`, `Allow: /`, declares `Sitemap:` | clear |
| middleware intercepting | `src/middleware.ts:427` matcher excludes `sitemap.xml` | clear |
| Bad XML | parses, correct sitemaps.org namespace, 15 `<loc>` | clear |
| DB failure → 500 | `sitemap.ts` wraps the RPC in try/catch, degrades to static entries | clear |
| Google seeing 5xx | GSC Page indexing reports **no server errors** | clear |
| Googlebot blocked | GSC URL Inspection → **Live Test: "URL is available to Google"** | clear |

The Live Test is the decisive one: Googlebot *can* fetch this URL. The failure was
in Google's **read/parse**, not our fetch.

## Root cause — `lastmod` was schema-invalid (two distinct defects)
**RC-A (first fix, `34cf7a9`):** `Video.updatedAt` / `User.updatedAt` /
`Category.createdAt` are `timestamp without time zone` with DB `TimeZone = UTC`, so
`get_sitemap_data` serializes them with **no zone designator at all**
(`2026-08-10T17:50:42.028`). Google: *"If you specify a time, but omit the
timezone, you'll get an invalid date error."*

**RC-B (second fix, `e735015`):** after RC-A Google stopped saying "could not be
read" — it fetched, discovered **15 pages**, and reported
**"Sitemap can be read, but has errors → Invalid date ×4"**, pointing at lines
60/66/72, i.e. exactly our four `<lastmod>` tags. The remaining defect was the
**fractional seconds**: `Date#toISOString()` emits `.028`, but sitemaps.org's W3C
datetime has no fractional-second form, and every documented valid example ends
`:ss+00:00` (`2004-09-22T14:12:14+00:00`, `2005-02-21T18:00:15+00:00`).

## Fix
`toW3cLastmod()` in **`src/lib/lastmod.ts`** (imported by `src/app/sitemap.ts`):
normalizes to whole seconds with an explicit `+00:00`, treats zone-less input as
UTC, converts non-UTC offsets, passes bare dates through, and returns `undefined`
rather than emit anything Google would flag. Covered by
`src/lib/lastmod.test.ts` (6 tests) so this can't regress a third time.

## Verified live (production, post-deploy)
`200` · `application/xml` · 15 `<loc>` · **0 invalid `lastmod`** · parses with the
correct namespace · all 15 sitemap URLs return **200** with a self-canonical.

## Still needed (blocked on Google login)
1. GSC session expired after a local server restart — **re-login, then remove +
   re-submit** the sitemap so Google re-reads the corrected file. Status should go
   `4 errors` → `Success` / `15 discovered`.
2. Watch the Page-with-redirect *Validate fix* (already started 2026-10-03);
   expect the overall bucket to stay non-empty because the 3 host variants must
   keep redirecting — the real signal is `/profile` dropping out.
3. Sitemap still advertises one fixture video (`0359d8ef-…`, title `test`). The
   e2e filter masks `testvideo-*` but not real-UUID test content; the real cure is
   deleting fixture rows from prod (open decision).
