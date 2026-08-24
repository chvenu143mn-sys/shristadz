# Changelog

## 0.2.0 — 2026-08-24 — Growth loop (f3a58d4)

**Referral** — `?ref=` captured on landing (`ReferralCapture`) and auto-claimed on signup/login (`claim_referral` RPC) via `ReferralAutoClaim` in `(main)/layout`.

**Landing & trust** — `/` is a real landing (H1 500+ chars, WaitlistForm, ABGate A/B), `ABGate` stores `getnayi:ab-variant` + `landing_view` event. `/about` ~700 chars, `/contact` ~500 chars + trust disclosure, JSON-LD Organization + WebSite + SoftwareApplication, `viewport maximumScale:5`.

**Upload & categories** — Category & audience cover always visible, cover under Video, dual photos (store `imageUrl` + required `realImageUrl`), disclosure chip `SELF_PURCHASED/AFFILIATE/PAID_PARTNERSHIP`, `imageUrl text`, Bunny upload `products/{userId}/{ts}{ext}` + admin transfer `POST /api/categories/[id]/transfer`.

**Agentic** — `proxy.ts` `Vary: User-Agent, Accept` (merged with `rsc` vary), `Accept: text/markdown` → `/api/markdown`, `/llms.txt`, `/opengraph-image`, `/404` markdown.

**Growth — 14 routes**
- SEO: `lib/bestQueries.ts` 8 slugs, `GET /api/products/[id]/dupes` (60/min, revalidate 120), `DupesSection` “Same vibe, kam daam”, `/best/[slug]` `revalidate 3600`, `sitemap.ts` bestRoutes.
- Q&A: `ProductQA` + `POST/GET /api/products/[id]/questions` on `product_questions` (42P01-safe).
- Alerts: `POST /api/alerts` + `DELETE /api/alerts/[id]` on `saved_product_alerts`, `/alerts` page, Profile → Price alerts.
- Compare: `compareStore.ts` (`getnayi:compare`, max 3), `CompareTray` in layout, `/compare?ids=` + `CompareClient` verdict grid.
- Affiliate: `GET /api/r/affiliate?to=` (adds `src=getnayi aff_ref` + 302, logs `affiliate_clicks`→`referral_events` fallback), `ProductDetailClient` Shop CTA via it.
- Weekly: `GET /api/weekly` (last 7d top 10), `WeeklyStrip` “Is hafte ka before-you-buy” on discover, now emits `weekly_click` via `batch-events`.
- Cohorts: `GET /api/cohorts/d7` (main + admin service-role) cohort 7–8d ago vs `interaction_events` 24h → `apps/admin/(panel)/cohorts`.
- A/B: `ABGate` + `GET /api/landing-tests` (views/waitlists/conv from `interaction_events`) → `apps/admin/(panel)/landing-tests`.
- Brand: `GET /api/brand-dashboard` (ProductLink.viewCount + `referral_events:affiliate_click` 30d) → `apps/admin/(panel)/brand-dashboard`, grouped under Growth in `AdminSidebar`.
- Watermark: `GET /api/videos/[id]/watermark`.
- Hygiene: `tsconfig.json` excludes `apps/admin` + `supabase/functions`, junk clean (GETNAYI war-room, feed preview pngs, design-preview, venu files).

**Fix** — `proxy.ts` Vary merge fix; `batch-events.ts` + `events/batch` now accept `weekly_click`/`landing_view`.

## 0.1.0 — initial
