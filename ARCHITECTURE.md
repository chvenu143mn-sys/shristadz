# Architecture — Getnayi 0.2.0

## Stack
Next.js 15.5 / React 19, Supabase (auth + Postgres + RPC), Bunny Stream (video), Prisma, Vercel.

## Growth loop — 14 routes/files
| Route/file | Purpose | Cache/rate-limit |
|---|---|---|
| `src/lib/bestQueries.ts` | 8 slugs `best/sunscreen-under-500`… + `parseBestSlug` + 500-char intro | static |
| `GET /api/products/[id]/dupes` | 60 candidates by price+category → 6 cheaper | 60/min, `s-maxage 120 swr 300` |
| `src/features/products/DupesSection.tsx` | “Similar under ₹X — Same vibe, kam daam” rail | client fetch |
| `GET /best/[slug]` | SEO list, `search_all` + `revalidate 3600` | ISR 3600 |
| `src/app/sitemap.ts` | merges static + `bestRoutes` from BEST_QUERIES | — |
| `POST/GET /api/products/[id]/questions` | `product_questions`, 42P01 fallback | — |
| `src/features/products/ProductQA.tsx` | “Ask your doubt” thread under product | client |
| `POST /api/alerts` / `DELETE /api/alerts/[id]` | `saved_product_alerts` | 60/20 per min |
| `GET /alerts` + `Profile -> Price alerts` | user alert list | — |
| `src/features/products/compareStore.ts` | `getnayi:compare` max 3 + CustomEvent | localStorage |
| `src/components/CompareTray.tsx` | floating `Compare (x/3)` | — |
| `GET /compare?ids=` | SSR ProductLink table + verdict | — |
| `GET /api/r/affiliate?to=` | appends `src/aff_ref`, logs `affiliate_clicks`→`referral_events`, 302 | — |
| `GET /api/videos/[id]/watermark` | watermarked HLS `getnayi.com · @user` | — |
| `GET /api/weekly` | last 7d `PUBLISHED` by viewCount top 10 | — |
| `src/components/WeeklyStrip.tsx` | “Is hafte ka” strip + `weekly_click` via `batch-events` | client |
| `GET /api/cohorts/d7` (main + `apps/admin/src/app/api/cohorts/d7`) | cohort 7–8d ago vs `interaction_events` 24h | service-role in admin |
| `apps/admin/(panel)/cohorts/page.tsx` | D7 % table | — |
| `src/components/landing/ABGate.tsx` | `getnayi:ab-variant` + `?v=a/b` + `landing_view` | localStorage |
| `GET /api/landing-tests` + `apps/admin/(panel)/landing-tests` | views/waitlists/conv from `interaction_events` | — |
| `GET /api/brand-dashboard` + `apps/admin/(panel)/brand-dashboard` | views/clicks/CTR per ProductLink 30d | — |
| `apps/admin/src/components/admin/AdminSidebar.tsx` | Groups Cohorts/Brand/Landing A/B under Growth | — |

## Agentic
`src/proxy.ts` rewrites `Accept: text/markdown` or agent UA to `/api/markdown` with `Vary: User-Agent, Accept` merged with Next `rsc` vary. `public/llms.txt`, `/opengraph-image`, `/not-found` markdown.

## Events
`POST /api/events/batch` accepts `view/like/save/share/comment/follow/progress/product_open/store_click/weekly_click/landing_view` → `supabase.rpc(record_events_batch)` + `increment_views_batch` for views. `src/lib/batch-events.ts` queues (max 100, flush 20 or 5s, beacon on `pagehide`).

## Auth referral
`ReferralCapture` (landing) → `localStorage getnayi:ref-code` → `ReferralAutoClaim` (layout) → `claim_referral(p_ref_code)` on signup/login.

## Config
`tsconfig.json` excludes `apps/admin` + `supabase/functions` so root `typecheck`/`next build` only check `src`. `next.config.js` no `ignoreBuildErrors`.
