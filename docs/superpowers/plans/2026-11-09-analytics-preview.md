# Analytics Preview Build — Implementation Plan

> For agentic workers: use superpowers:executing-plans (native) — the author executes natively in this session.
> Spec: `docs/superpowers/specs/2026-11-09-analytics-redesign-design.md` (approved).
> Goal: build creator analytics redesign + new brand dashboard behind a preview flag so the user can review with real data before promotion.

## Global constraints

- Tokens only: use `colors`/`radius` from `@/design-system` inline, or Tailwind token utilities (bg-bg, bg-surface, border-line, text-ink-2/3, text-accent, rounded-rsm, …). No raw hex in files checked by `verify:tokens`.
- Main-app responsive composition (AGENTS.md): mobile <768 single column; ≥768 side nav + 4-up KPIs; no ad hoc breakpoints beyond 768/1024.
- New RPC must be ownership-guarded; admins may read any brand (mirror `touch_notification_delivery_engagement`).
- `database.types.ts` edits in BOTH `src/types` and `apps/admin/src/types` (byte-identical).
- No changes to event ingestion, creator analytics API contract, or export behavior.
- Gates: typecheck, lint, verify:tokens/css/illustrations, `npm test`, typecheck root+admin.

## Task 1 — Brand dashboard RPC (migration)

**Create `supabase/migrations/202611091001_brand_dashboard_stats.sql`**

- `create or replace function public.brand_dashboard_stats(p_user_id text, p_since timestamptz) returns jsonb` — security definer, search_path public.
- Ownership: if `auth.uid()::text is distinct from p_user_id` and caller not ADMIN → return `null` (or raise; prefer `raise exception 'Forbidden'`? No — return null-safe: raise 'Forbidden').
- Resolve product links: `select id from public."ProductLink" where "brandId" = p_user_id` (+ fallback `"createdBy" = p_user_id`).
- Count event types `product_impression`, `product_open`, `store_click`, `coupon_copy` on `interaction_events` for product_link_id in set, `created_at >= p_since`, and per day + totals.
- Compute previous-window totals (duration = now() - p_since; window prev = [p_since - duration, p_since)) for deltas.
- Return jsonb: `{ totals: {...}, prevTotals: {...}, daily: [{day, impressions, opens, clicks, coupons}], products: [{productLinkId, title, impressions, opens, clicks, coupons}] }`.
- `create index if not exists idx_interaction_events_product_link_created on public.interaction_events (product_link_id, event_type, created_at);`
- Grants: revoke anon/public/authenticated? → keep authenticated + service_role execute.

## Task 2 — Brand API route

**Create `src/app/api/brand/dashboard/route.ts`** — GET; `createClient()`; 401 anon; role guard (fetch User row; role BRAND else 403); `range` ∈ d7/d30/d90 (default d30) → `p_since`; call `rpc("brand_dashboard_stats", { p_user_id: user.id, p_since })`; 200 json.

**Create `src/app/api/brand/dashboard/route.test.ts`** — mock supabase/server + rate-limit; test 401, 403 non-brand, 200 shape, range mapping (d30 → p_since = now-30d).

## Task 3 — Brand dashboard page

- **Create `src/app/(main)/brand/dashboard/page.tsx`** (server): `getCurrentUser()` else redirect /login; role BRAND else redirect /settings; render `<BrandDashboardClient />`.
- **Create `src/app/(main)/brand/dashboard/BrandDashboardClient.tsx`** (client): fetch `/api/brand/dashboard?range=`; segmented range (7D/30D/90D); mobile KPI strip + desktop 4-up grid; opens-vs-clicks SVG area/line chart (inline styles using C tokens); top products list/table with trend bars; deal funnel card; loading / error / empty states.
- **Create `src/app/(main)/brand/dashboard/brand-dashboard.css`** ONLY if needed; prefer Tailwind token utilities + inline styles to satisfy verify:tokens (keep CSS minimal/empty default).

## Task 4 — Creator analytics redesign (preview switch)

- **Create `src/app/(main)/creator/workspace/WorkspaceAnalyticsV2.tsx`** — new presentation, preserving load/range/export logic from `WorkspaceAnalytics.tsx` (read it first, reuse helpers: fmt, fmtWatch, pctOf, shortDay, fillIstDaySeries, RANGE_IDS, CHART_METRICS, TOP_METRICS, sources/channels/categories/insights/day-drilldown).
- Mobile: horizontal scroll KPI strip; segmented range row; cards single column; list rows for top videos; bottom sheet not required (use inline expandable) — keep simple: segmented + cards.
- Desktop: KPI 4-up; grid with chart card + secondary card; full table.
- `WorkspaceAnalytics.tsx` unchanged; **modify `CreatorWorkspaceClient.tsx`** to render `WorkspaceAnalyticsV2` when `process.env.NEXT_PUBLIC_ANALYTICS_PREVIEW === "true"`, else existing.

## Task 5 — Brand manage preview link (only when flag)

- **Modify `src/app/(main)/brand/manage/page.tsx`**: if `process.env.NEXT_PUBLIC_ANALYTICS_PREVIEW === "true"`, add a "Preview analytics dashboard →" link to `/brand/dashboard`.

## Task 6 — Verification

- `npm run typecheck` (root + admin after types mirror), `npm run lint`, `npm run verify:tokens`, `npm run verify:css`, `npm run verify:illustrations`.
- `npm test` (root) — new route tests + existing pass.
- Add RPC fn to both `database.types.ts` copies (Functions union).
- Commit per task group; do not push (preview review first).

## Acceptance

- `?preview=1` build-time flag: `NEXT_PUBLIC_ANALYTICS_PREVIEW=true` renders new creator UI; `/brand/dashboard` reachable via direct URL / manage-page link.
- Preview runnable with real data (dev server) — user reviews before promote.
