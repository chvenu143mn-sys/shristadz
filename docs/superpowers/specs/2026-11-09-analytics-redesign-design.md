# Analytics Redesign — Design Spec (Creator + New Brand Dashboard)

> Date: 2026-11-09 · Status: **implemented** (code verified 2026-11-14; kept as design record)
> Companion preview: `docs/design-preview/analytics-v1.html` (approved v1 look)

> Reconciliation (2026-11-14, EGM consolidated review): this spec's §11 expansion
> has shipped as separate artifacts — `202611091002_creator_insights.sql`,
> `202611091003_brand_deal_stats.sql`, and the per-video/per-deal surface. The
> §11 surfaces supersede §2's "unchanged" list. Brand dashboard delivery uses
> `brand_dashboard_stats` (ownership resolved via `ProductLink.dealId → Deal`,
> not the non-existent `ProductLink.brandId/createdBy`), with `p_since` clamped
> to ≤366 days inside the RPC and the route permitting BRAND or ADMIN (RPC
> guard parity). The preview env flag is the promotion mechanism (query-param
> + `NEXT_PUBLIC_ANALYTICS_PREVIEW`, consolidated to the env flag). Open
> decisions resolved: brand range set d7/d30/d90; `product_open` confirmed in
> the `202610140001` allowlist. Where this document conflicts with the code,
> the code wins (AGENTS.md drift law).

## 1. Goal

Redesign the **creator analytics** surface and build a new **user-facing brand dashboard**, both device-native (mobile + desktop), within Getnayi's locked design system. Reuse existing data where present; add a brand-scoped analytics data path. Deliver first as an **isolated live preview**, then production.

## 2. Scope

### In scope
- **Creator Analytics** — rebuild `WorkspaceAnalytics` UI (route: existing workspace tab, `/creator/workspace`). Same data contract, new presentation.
- **Brand Dashboard** — new page `/brand/dashboard` (linked from `/brand/manage`), new API `/api/brand/dashboard`, new user-scoped RPC for event counts.
- Device-native layout system for both (mobile <768px, tablet/desktop ≥768px per app-wide responsive rules).

### Out of scope
- Per-video analytics page (`/settings/media/[id]/analytics`) — unchanged in this iteration.
- Admin console brand-dashboard — unchanged (data source overlap is intentional; both read the same ledger).
- New metrics, events, or tracking producers. No changes to `interaction_events` ingestion.
- Export formats beyond the existing creator CSV.

## 3. Surfaces & routes

| Surface | Route | Access |
|---|---|---|
| Creator Analytics (tab in workspace) | `/creator/workspace` (existing) | CREATOR (or BRAND with creator capability) with `entitlements.analytics` |
| Brand Dashboard (new) | `/brand/dashboard` | BRAND role only; server-rendered route guard same as `/brand/manage` |

## 4. Data contracts

### 4.1 Creator (existing, unchanged)
- `GET /api/creator/analytics?range=<RangeId>` → `FullAnalytics` = `AnalyticsPayload & { range: RangeMeta; insights: Insight[] }`
- `RANGE_IDS = ["today","d7","d28","d30","d90","this-month","last-month"]`
- Export: `GET /api/creator/analytics/export?range=<RangeId>` (CSV) — keep.
- UI surface: current `WorkspaceAnalytics.tsx` is the only consumer — rebuild it; do not change `/api/creator/analytics` shape (other consumers/tests depend on it).

### 4.2 Brand (new)
- **New RPC** `brand_dashboard_stats(p_user_id text, p_since timestamptz)`:
  - SECURITY DEFINER, `search_path=public`; ownership guard: caller (`auth.uid()`) must equal `p_user_id` **or** be ADMIN (mirrors `touch_notification_delivery_engagement` pattern).
  - Resolves the brand's `ProductLink` rows via `brandId = p_user_id` (ProductLink.brandId; fallback `createdBy = p_user_id`).
  - Counts per `event_type` (`product_impression`, `store_click`, `coupon_copy`, and `product_open` if present in ingestion allowlist — verify in `202610140001_secure_event_ingestion.sql` before finalizing; include only types that exist) and per day for `p_since` -> now.
  - Returns: totals row (impressions, opens, store_clicks, coupon_copies, plus deltas vs previous equal window), daily series (day → counts), per-product aggregates (product_link_id → impressions/opens/clicks/coupons).
  - Grants: `authenticated` + `service_role`; revoked from anon/public.
- **New API** `GET /api/brand/dashboard?range=<RangeId>`:
  - Server session user; 401 if unauthenticated, 403 if role ≠ BRAND (or no brand profile).
  - Maps `RangeId` (subset: d7/d30/d90 — brand ranges; map to `p_since`), calls RPC, shapes response.
- **New page** `/brand/dashboard`:
  - Server component guard (like `/brand/manage`), client dashboard component.

## 5. Design system constraints (from DESIGN.md + tokens)

- Pure black canvas `#000000`; solid surfaces `#111318` / `#18191F`; border `#26292F`.
- Single accent vermillion `#E8491D` (filled CTA `#C93E17`) — used ONLY for the primary series + primary button on a surface. No blue, no purple, no neon glow.
- `#D7D9DE` ink; numeric tabular-nums for all values; delta chips: green `#4ADE80` up / `#F87171` down.
- Radius rmd 12px on cards/buttons; charts use token colors only.
- Font: Geist (var(--font-geist-sans)) — no new font.
- No uppercase labels, no glassmorphism on solid bg, no custom illustrations (empty states = monochrome Lucide icon + title + body).
- Empty/loading/error states required for all data panels.

## 6. Device-native layout

### Mobile (<768px)
- Sticky, horizontally-scrollable KPI strip (top 4 KPIs, min-width ~132px cards, delta chips). No box-shadow; bottom hairline separator.
- Range control: segmented control on top (full width row) — 7D/28D/90D for brand; creator keeps its existing range set but presented as segmented (smaller, scrollable if needed). Range picker opens a bottom sheet style modal on mobile.
- Cards full-width, single column; charts are single-series (or max two series) and simplified; tables collapse to list rows (title + primary metric + trend).
- Touch targets ≥44px; sticky page title bar.

### Tablet/Desktop (≥768px)
- Standard app shell (side nav 232px at ≥768px + top bar).
- KPI row: 4-up grid; charts side-by-side (1.6fr/1fr); full tables with hover row states; Export button in top bar.
- Range segmented control in top bar (desktop).

## 7. Isolated preview → production (rollout)

1. **Implement** both surfaces behind a temporary flag:
   - Creator: the workspace tab switches to the new component when `?preview=analytics` query param present **or** a `NEXT_PUBLIC_ANALYTICS_PREVIEW` build-time flag is set (decide in plan).
   - Brand: `/brand/dashboard` route is added but **not linked** from nav until preview approved (reachable via direct URL).
2. **Preview**: user reviews on preview deployment or local dev with real data.
3. **Promote**: link `/brand/dashboard` from `/brand/manage`; make creator tab default; remove preview flag.
4. **Rollback**: deleting the route/link + flag flip is sufficient; RPC is additive and harmless.

## 8. Testing

- **RPC**: vitest not applicable for SQL; verify via SQL read-only checks (migration file + review) and manual API smoke during preview. Add migration comment documenting ownership guard.
- **API route** `/api/brand/dashboard`: unit tests mocking the supabase client + RPC (pattern: `apps/admin` route tests or `src/app/api` tests).
- **Components**: vitest component tests for mobile/desktop behaviors where meaningful (KPI strip scroll container, range control sheet, empty/error states).
- **Gate**: `npm run typecheck`, `lint`, `verify:tokens`, `verify:css`, `verify:illustrations`, `npm test`, `npm run test:visual` (new static routes for both surfaces if they are static-renderable; else component tests).

## 9. Risks & mitigations

| Risk | Mitigation |
|---|---|
| Brand RPC perf at scale (full-table scans) | RPC aggregates in SQL with existing indexes on `interaction_events(product_link_id, event_type, created_at)`; add index if missing (check migration `202610140001`); limit to p_since window |
| Event type vocabulary drift | Verify allowlist before finalizing RPC; only count types that exist |
| Brand with zero products | Empty states on all panels; dashboard still renders with zeros |
| Designer-approved look diverges from locked tokens | All components consume `src/design-system` tokens only; `verify:tokens` gate |
| Main app render regressions | `test:visual` gate; new routes/static pages get baselines only after intentional design approval |

## 11. Scope expansion (2026-11-09, user-approved)

- **New surfaces added:** per-video analytics redesign (existing route `/settings/media/[id]/analytics`), new All-Videos analytics view, new per-deal analytics, new All-Deals analytics view (brand-facing).
- **Insight additions (light/medium backend, existing tables only):**
  1. Audience retention curve per video (watch_progress buckets)
  2. Follower growth over time (follow events per day)
  3. Best time-to-post (hour-of-day view distribution)
  4. Period compare side-by-side (previous-window daily series)
  5. Recency / last-24h pulse card
  6. Returning-shopper rate (brand)
  7. Per-deal lifetime curve (views/opens by day since publish)
- **Removed from scope (user decision):** revenue/earnings analytics, notification-driven traffic attribution, geo/device splits (need new tracking + business decision).

## 12. Open decisions (resolve in plan)

- Brand range set: 7D / 30D / 90D only (lock in plan; RPC supports arbitrary `p_since`).
- Preview flag mechanism: query param vs env flag (recommend env flag `NEXT_PUBLIC_ANALYTICS_PREVIEW` + direct-URL brand route).
- Whether product_open event exists in ingestion allowlist (verify `202610140001`).
