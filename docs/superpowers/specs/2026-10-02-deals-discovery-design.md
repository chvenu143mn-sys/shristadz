# Deals Discovery — Design Spec

**Date:** 2026-10-02
**Status:** Draft (awaiting approval → writing-plans → implementation)
**Scope:** Complete Deals discovery system — database, backend APIs, admin panel, frontend route, security, tests, audits.

**Design Read:** A discovery/browse surface for deal hunters + brands, premium dark, leaning on the Getnayi design system (black canvas `#000000`, charcoal surfaces, vermilion accent `#E8491D`, Geist Sans, Lucide icons only).

---

## 1. Intent

**Outcome:** A first-class `Deal` content type that brands (and admins) can create directly, surfaced on a dedicated `/deals` route, managed in the admin panel, with full lifecycle, rate limiting, audit logging, analytics, and tests.

**What this is:**
- A **discovery layer** — deals link out to external stores via the existing `openExternalUrl` / `openStoreLink` path. No checkout, cart, payments, or affiliate ledger (Phase 1 constraint).
- A **new content surface** alongside feed/discover — not embedded in videos.
- A **brand self-service capability** — brands post deals without creator subscription/onboarding gates.

**What this is NOT:**
- Not a checkout flow. Not an affiliate ledger. Not a coupon engine.
- Not a replacement for `ProductLink` (products stay video-anchored; deals are standalone or product-linked).

**Success criteria (completion gate — all must pass):**
```
npm run typecheck
npm run lint
npm run verify:css
npm run verify:illustrations
npm run verify:tokens
npm run test:visual        (zero baseline updates — this is additive UI, not a redesign)
npm run build              (in temp copy: C:\Users\venug\AppData\Local\Temp\opencode\buildcheck)
cd apps/admin && npm run typecheck && npm run lint
```

---

## 2. Constraints (from AGENTS.md / DESIGN.md — non-negotiable)

1. **Design tokens only** — `colors`, `spacing`, `typography`, `zIndex` from `src/design-system/`. No raw hex in components. Accent is `#E8491D` / filled CTA `#C93E17` / press `#B23511` (AGENTS.md's `#FF6A00` is stale; DESIGN.md wins).
2. **No custom illustrations** — monochrome Lucide icons + title + body for empty/loading/error states. Enforced by `verify:illustrations`.
3. **No Prisma** — hand-authored migrations in `supabase/migrations/`, applied via Supabase SQL editor / MCP. Never ORM schema-sync (would drop unmodeled tables).
4. **Responsive system is universal** — 3 device classes, breakpoints 768 / 1024 only. Browse pages use exactly two measures: **960px wide** (discover/search/category/product) and **720px narrow** (profile/settings/activity). `/deals` is a browse/discovery page → **960px**.
5. **Server components by default**; `"use client"` only when needed.
6. **No comments in code unless asked.**
7. **Visual gate**: `test:visual` must pass with **zero updated snapshots**. This feature adds a new route — new routes are not in the visual baseline, so baselines must not change. If they do, it's a regression.
8. **Admin app** (`apps/admin/`) is a separate Next.js 16 project — `proxy.ts` (not `middleware.ts`), service-role client confined to server code, `requireAdminOrResponse` on every route, `logAdminAction` on every mutation.
9. **Analytics are consent-gated** — PostHog events no-op unless `ANALYTICS === "granted"`.
10. **Secrets never committed** — `.env.local` / Vercel env only.

---

## 3. Data model (migration 1: schema)

**File:** `supabase/migrations/202610020001_deals.sql`

### 3.1 New table `Deal`

```sql
create table if not exists public."Deal" (
  id              text primary key default encode(gen_random_bytes(16), 'hex'),
  "brandId"       text not null references public."User"(id) on delete cascade,
  "productLinkId" text references public."ProductLink"(id) on delete set null,
  "videoId"       text references public."Video"(id) on delete set null,
  "categoryId"    text references public."Category"(id) on delete set null,
  title           text not null,
  description     text,
  url             text not null,
  "imageUrl"      text,
  "mrp"           numeric,
  "salePrice"     numeric,
  "discountPercent" numeric generated always as (
                    case when "mrp" is not null and "salePrice" is not null and "mrp" > 0
                         and "salePrice" < "mrp"
                    then round(("mrp" - "salePrice") / "mrp" * 100, 0) end
                  ) stored,
  "couponCode"    text,
  status          text not null default 'DRAFT',
  "startsAt"      timestamptz,
  "endsAt"        timestamptz,
  "viewCount"     integer not null default 0,
  "tapCount"      integer not null default 0,
  "createdBy"     text not null,
  "createdAt"     timestamptz not null default now(),
  "updatedAt"     timestamptz not null default now(),
  constraint "Deal_status_check" check (status in ('DRAFT','PENDING_REVIEW','ACTIVE','EXPIRED','ARCHIVED')),
  constraint "Deal_price_check" check (
    ("mrp" is null or "mrp" >= 0) and ("salePrice" is null or "salePrice" >= 0)
  ),
  constraint "Deal_dates_check" check ("endsAt" is null or "startsAt" is null or "endsAt" > "startsAt")
);

create index if not exists "Deal_status_endsAt_idx" on public."Deal" (status, "endsAt");
create index if not exists "Deal_brandId_idx" on public."Deal" ("brandId");
create index if not exists "Deal_createdAt_idx" on public."Deal" ("createdAt" desc);
create index if not exists "Deal_categoryId_idx" on public."Deal" ("categoryId");
create index if not exists "Deal_title_trgm_idx" on public."Deal" using gin (title gin_trgm_ops);
```

**Decision 4 (2026-10-04): `categoryId` is the category source of truth.** Chips on `/deals` filter on `Deal.categoryId` directly — NOT through `ProductLink → Product → Category`. This keeps filters working for every deal (linked or not) and severs the accidental dependency on the product-linking wiring (Decision 3).

**Column notes:**
- `brandId` → `User(id)` where `role='BRAND'` (the `User` row already exists; brands are admin-set today).
- `productLinkId` optional: a deal MAY anchor to an existing `ProductLink` (reuse its price/image/URL data) but is not required to.
- `videoId` optional: a deal MAY be promoted from a video that features it.
- `discountPercent` is a **stored generated column** — computed, never hand-written (mirrors `ProductLink.discountPercent` convention from `20260831050000`).
- `status` is a text column with a CHECK constraint (not a Postgres enum) — matches every other status column in this schema (`Video.status`, `User.role`, etc.).
- `createdBy` = admin id when created from the panel, brand id when self-posted (for audit attribution).

### 3.2 Extend `ProductLink`

```sql
alter table public."ProductLink"
  add column if not exists "dealId" text references public."Deal"(id) on delete set null;

create index if not exists "ProductLink_dealId_idx" on public."ProductLink" ("dealId");
```

**Direction rationale:** `ProductLink.dealId` (not `Deal.productLinkId` only) lets a video's product tag light up as "Part of a deal" — the reverse lookup the feed dock needs. Both FKs coexist: `Deal.productLinkId` anchors the deal to a product; `ProductLink.dealId` lets any link on any video point at a deal. Wait — **two FKs between the same pair is a cycle on delete.** Resolve: keep **only `ProductLink.dealId`** as the link, and drop `Deal.productLinkId`. A deal references products through its own `ProductLink` rows being tagged with `dealId`.

**Revised model (final):**
- `Deal` owns **zero or more** `ProductLink` rows via `ProductLink.dealId`.
- `Deal` has its own `url`/`title`/price fields so a deal works with no product link at all (standalone brand deal).
- When a deal references existing products, the admin/brand action sets `dealId` on those `ProductLink` rows.
- No circular FK.

### 3.3 RLS policies

RLS is **enabled** on `Deal` (all public tables in this project have RLS; service role bypasses it):

```sql
alter table public."Deal" enable row level security;

-- Anyone (including anon) can read ACTIVE deals that are currently in-window.
create policy "Deal_read_active" on public."Deal"
  for select using (
    status = 'ACTIVE'
    and ("startsAt" is null or "startsAt" <= now())
    and ("endsAt" is null or "endsAt" > now())
  );

-- Owners (brands) can read all their own deals.
create policy "Deal_read_own" on public."Deal"
  for select using (auth.uid()::text = "brandId");

-- Owners can insert their own deals (status always starts DRAFT/PENDING_REVIEW —
-- enforced in the API, since RLS cannot constrain column values on insert
-- without a check in the policy; the API is the enforcement point).
create policy "Deal_insert_own" on public."Deal"
  for insert with check (auth.uid()::text = "brandId");

-- Owners can update their own non-terminal deals (never status → ACTIVE: moderation).
create policy "Deal_update_own" on public."Deal"
  for update using (
    auth.uid()::text = "brandId"
    and status in ('DRAFT','PENDING_REVIEW')
  );

-- Owners can archive (soft) their own deals; never hard-delete from the client.
create policy "Deal_delete_own" on public."Deal"
  for delete using (auth.uid()::text = "brandId" and status in ('DRAFT','PENDING_REVIEW'));
```

Admin uses the **service role** (`createAdminClient()`) which bypasses RLS — same as videos/users/etc.

### 3.4 RPC `expire_deals()`

```sql
create or replace function public.expire_deals()
returns integer
language plpgsql
security definer
set search_path to 'public', 'pg_temp'
as $$
declare n integer;
begin
  update public."Deal"
     set status = 'EXPIRED', "updatedAt" = now()
   where status = 'ACTIVE'
     and "endsAt" is not null and "endsAt" <= now();
  get diagnostics n = row_count;
  return n;
end $$;

grant execute on function public.expire_deals() to service_role;
```

Called from the admin deals list API (service-role client). The public list API does **not** call it: `get_deals` is already time-filtered through `deal_in_window`, so public readers never see an out-of-window deal regardless of sweep state — and `expire_deals` is granted to `service_role` only, so the user-session client cannot (and need not) invoke it. Cheap single-statement sweep, no cron needed for Phase 1 (matches the project's "freshness without infra" pattern).

### 3.5 RPC `get_deals()` (public read, denormalized for the grid)

```sql
create or replace function public.get_deals(
  p_category text default null,
  p_limit int default 24,
  p_offset int default 0,
  p_q text default null
)
returns table (
  id text, "brandId" text, title text, description text, url text,
  "imageUrl" text, "mrp" numeric, "salePrice" numeric,
  "discountPercent" numeric, "couponCode" text, "endsAt" timestamptz,
  "viewCount" integer, "tapCount" integer, "createdAt" timestamptz,
  brand_name text, brand_username text, brand_image text, brand_verified boolean
)
language sql
stable
security definer
set search_path to 'public', 'pg_temp'
as $$
  select d.id, d."brandId", d.title, d.description, d.url, d."imageUrl",
         d."mrp", d."salePrice", d."discountPercent", d."couponCode",
         d."endsAt", d."viewCount", d."tapCount", d."createdAt",
         u.name, u.username, u.image, u."isVerified"
  from public."Deal" d
  join public."User" u on u.id = d."brandId"
  where d.status = 'ACTIVE'
    and (d."startsAt" is null or d."startsAt" <= now())
    and (d."endsAt" is null or d."endsAt" > now())
    and (p_category is null or d."categoryId" = p_category)
    and (p_q is null or d.title ilike '%' || p_q || '%')
  order by d."createdAt" desc
  limit least(greatest(p_limit, 1), 60) offset greatest(p_offset, 0);
$$;
```

*(Final column names/aliases reconciled against `Product`/`Category` column names during implementation — `Product.categoryId` verified against `schema-audit.txt` at implementation time.)*

### 3.6 Analytics columns

`viewCount` / `tapCount` on `Deal` are maintained by one SECURITY DEFINER RPC, `record_deal_event(p_deal_id, p_kind)`:
- `tap` — fired by the main-app `POST /api/deals/[id]/tap` route (rate-limited). Returns false for out-of-window deals, so a stale card's tap 404s and is never counted.
- `view` — fired best-effort (fire-and-forget) by `GET /api/deals/[id]`.
- Both paths also insert an `interaction_events` row (`event_type='deal_tap'|'view'`, `target_id = deal id`, `viewer_id = auth.uid()` or null for guests), reusing the existing `(viewer_id, event_type, video_id, product_link_id, target_id, ref_code, meta)` shape. **No new event table.** This is what powers the admin funnel later.

---

## 4. Migration 2: rate limits

**File:** `supabase/migrations` is NOT where rate limits live — they're app-level.

**Main app** — `src/lib/rate-limit.ts`:
```ts
export const DEALS = { limit: 30, windowMs: 60_000 } as const;        // public list/detail reads
export const DEAL_TAP = { limit: 20, windowMs: 60_000 } as const;      // tap counter writes
export const DEAL_POST = { limit: 10, windowMs: 3600_000 } as const;   // brand self-posting
```

**Admin app** — reuse the existing IP-level `rateLimitGuard` in `apps/admin/src/lib/session.ts` (300/min per IP). No new admin bucket needed; the guard already wraps every `/api/*` route. (The "admin store reuse" decision from the summary = reuse `createRateLimitStore()` from `apps/admin/src/lib/rate-limit-store.ts` if per-action admin limits are added — Phase 1: not needed.)

---

## 5. Backend APIs

### 5.1 Main app (user-session client, RLS) — `src/app/api/deals/`

| Route | Method | Auth | Rate limit | Purpose |
|---|---|---|---|---|
| `/api/deals` | GET | optional | `DEALS` | List ACTIVE deals (calls `expire_deals()` first, then `get_deals()`). Query: `?category=&limit=&offset=&q=` |
| `/api/deals/[id]` | GET | optional | `DEALS` | Deal detail + brand card + linked products |
| `/api/deals/[id]/tap` | POST | optional | `DEAL_TAP` | Increment `tapCount`, insert `interaction_events` row (`event_type='deal_tap'`) |
| `/api/deals/new` | POST | **required, `role='BRAND'`** | `DEAL_POST` | Brand self-post → creates deal with `status='PENDING_REVIEW'` (separate path from the GET list — a `POST /api/deals` on the same route file would complicate the list's cache headers) |

**POST /api/deals validation** (server-side, never trust the client):
- `title`: 3–80 chars, trimmed.
- `description`: optional, ≤ 500 chars.
- `url`: `isAllowedProductUrl()` from `src/lib/product-url.ts` (https + marketplace allowlist) — **same gate as product links**. Brand-owned shopify stores pass via `*.myshopify.com`.
- `imageUrl`: optional, must be `https:` and pass a URL parse (no data: / javascript:).
- `mrp` / `salePrice`: optional non-negative numbers; `salePrice < mrp` when both present.
- `couponCode`: optional, ≤ 32 chars, `[A-Za-z0-9_-]`.
- `categoryId`: optional; when present must reference an existing `Category` row (drives the `/deals` filter chips).
- `startsAt` / `endsAt`: ISO-8601; `endsAt > startsAt`; `endsAt` capped at 365 days out; optional.
- Role check: `user.app_metadata.role === 'BRAND'` **or** `User.role === 'BRAND'` read server-side (the `handle_new_user` trigger always sets `USER`; only admin promotes to `BRAND`). Also reject `role='SUSPENDED'`.
- Creates with `status='PENDING_REVIEW'` (brands never self-publish — moderation queue).
- Rate-limited per user AND per IP (`ipKey`).

**GET list response shape:**
```ts
type DealCard = {
  id: string; title: string; description: string | null;
  url: string; imageUrl: string | null;
  mrp: number | null; salePrice: number | null; discountPercent: number | null;
  couponCode: string | null; endsAt: string | null;
  viewCount: number; tapCount: number; createdAt: string;
  brand: { id: string; name: string; username: string; image: string | null; verified: boolean };
};
```

### 5.2 Admin API — `apps/admin/src/app/api/deals/`

Mirror `videos` exactly:

| Route | Method | Purpose |
|---|---|---|
| `/api/deals` | GET | List w/ `?status=&q=` filters, joins `User!Deal_brandId_fkey`, limit 100, ordered `createdAt desc`. Calls `expire_deals()` first. |
| `/api/deals` | POST | Admin creates a deal (can set `status` directly, incl. `ACTIVE`). |
| `/api/deals/[id]` | GET / PATCH / DELETE | Detail / status+field update / hard delete (DRAFT only). |
| `/api/deals/bulk` | PATCH | `{ ids, status }` — validate `isInSet(status, DEAL_STATUSES)`, update, notify brand, `logAdminAction`. |

**Every mutation** → `logAdminAction({ action: "deal.create" | "deal.update" | "deal.status.update" | "deal.delete" | "deal.bulk.status", resourceType: "Deal", resourceId, before, after, request })`.

**Validation** → new `DEAL_STATUSES` set in `apps/admin/src/lib/validate.ts`:
```ts
export const DEAL_STATUSES = ["DRAFT", "PENDING_REVIEW", "ACTIVE", "EXPIRED", "ARCHIVED"] as const;
```

**Brand notifications** → reuse `notifyUser()` + a `dealStatusAlert` helper mirroring `videoStatusAlert` in `apps/admin/src/lib/notify.ts` (ACCOUNT_UPDATE or MODERATION type — match existing types).

**State machine (enforced in PATCH/bulk):**
```
DRAFT ──────────► PENDING_REVIEW ──► ACTIVE ──► EXPIRED
  │                    │               │           │
  └──► ARCHIVED ◄──────┘               └──► ARCHIVED
                                    EXPIRED ──► ARCHIVED
                                    EXPIRED ──► ACTIVE   (re-extend endsAt required)
```
Illegal transitions → 400 `{ error: "Invalid status transition" }`.

---

## 6. Admin panel UI

**Sidebar** — `apps/admin/src/components/admin/AdminSidebar.tsx`, Content group, after `Videos`:
```ts
{ href: "/deals", label: "Deals", icon: Tag },   // lucide Tag (add to import)
```

**Page** — `apps/admin/src/app/(panel)/deals/page.tsx`, mirroring `videos/page.tsx`:
- `PageHeader` + filter chips (`all | pending_review | active | draft | expired | archived`).
- `DataTable` with columns: checkbox (selectable), title (link to detail), brand, discount %, status (`StatusBadge` — add tones: `active`, `draft`, `expired`, `archived` already map; `pending_review` → pending tone), ends-at, created.
- Search input (server-side `q`).
- Row actions: sheet with status transitions + edit.
- Bulk action bar: `PENDING_REVIEW | ACTIVE | ARCHIVED` via `/api/deals/bulk`.
- Empty/loading/error states: Lucide `Tag`/`Loader`/`AlertTriangle` + title + body (no illustrations).

**Detail page** — `apps/admin/src/app/(panel)/deals/[id]/page.tsx` (optional Phase 1: row click opens a `Sheet` instead, like videos does).

**StatusBadge** — add tones in `apps/admin/src/components/admin/StatusBadge.tsx`:
```ts
draft: "bg-white/8 text-ink-3",
expired: "bg-white/8 text-ink-3",
archived: "bg-white/8 text-ink-3",
```
(`active`, `pending` already exist.)

---

## 7. Frontend — `/deals` route

### 7.1 Files

```
src/app/(main)/deals/page.tsx          — server component, metadata, data fetch (force-dynamic not needed; use fetch with revalidate OR direct RPC)
src/app/(main)/deals/loading.tsx       — DealsSkeleton (mirror DiscoverSkeleton pattern)
src/app/(main)/deals/DealsClient.tsx   — "use client": grid, filters, tap handler
src/features/deals/deals.css           — styles, token-driven (dc-* pattern → dl-* prefix)
src/features/deals/loadDeals.ts        — data loader (mirror loadDiscover.ts caching)
```

**Page metadata:**
```ts
export const metadata: Metadata = {
  title: "Deals",
  description: "Live deals from brands on Getnayi — discounts, coupons and limited offers.",
  alternates: { canonical: "/deals" },
};
```

### 7.2 Layout (960px measure, mobile-first)

```
┌ topbar (sticky, back btn + "Deals" + search icon) ───────────┐
├ filter chips (All | <categories from Category table>) ─────────┤  ← sticky under topbar, horizontal scroll; filters on Deal.categoryId (Decision 4)
├ 960px shell ──────────────────────────────────────────────────┤
│  ┌ deal card (2-col mobile / 3-col ≥768 / 4-col ≥1024) ─────┐ │
│  │ 1:1 image            │  discount badge (accent, top-left)│ │
│  │                      │  countdown pill if endsAt < 72h   │ │
│  │                      │  title (2-line clamp)             │ │
│  │                      │  ₹mrp struck / ₹salePrice         │ │
│  │                      │  brand row (avatar + name + ✓)     │ │
│  │                      │  [Open deal] CTA (single accent)  │ │
│  └──────────────────────────────────────────────────────────┘ │
├ empty state: Tag icon + "No deals right now" + body           │
└ bottom padding: calc(76px + safe-area)                        │
```

**CSS rules (`deals.css`):**
- Prefix `dl-`, mirror `discover.css` structure: `--dl-bg: var(--color-bg)` etc. — **all tokens referenced, zero raw hex** (except white/black literals already used in discover.css for text-shadow/scrim, which pass verify:tokens).
- `.dl-shell { max-width: 960px; margin: 0 auto; padding: 0 16px; }`
- Grid: `grid-template-columns: repeat(2,1fr)` → `@media(min-width:768px) repeat(3,1fr)` → `@media(min-width:1024px) repeat(4,1fr)` + `max-width:960px`.
- Discount badge: `background: var(--color-accent); color: var(--color-accent-ink);` — pills use `--radius-full`; cards `--radius-rmd` (12px).
- Countdown pill uses `--color-accent-soft` bg + `--color-accent` text (not a filled CTA — accent budget: **one filled accent CTA per card** = the "Open deal" button, `--color-accent-cta` bg).
- Focus-visible: `outline: 2px solid rgba(255,255,255,.28); outline-offset: 2px;` (same as discover).
- No uppercase labels anywhere (DESIGN.md principle 1).

### 7.3 Navigation

**Decision: discover-led entry + bottom nav is NOT changed in Phase 1.**

Rationale: the mobile BottomNav already has 6 items (Home, Discover, Create, Saved, Activity, Profile) — adding a 7th breaks the icon rhythm and touches visual baselines. Instead:
- `/discover` gets a **"Deals" chip** in the existing chip row (first position when active deals exist) linking to `/deals`, plus an optional "Today's deals" horizontal rail section (only rendered when deals exist → no empty chrome).
- `/deals` is reachable by direct URL and from the deals rail card.
- **If a nav entry is wanted later**, it's a separate visual-baseline-affecting change with its own `test:visual:update` pass.

*(Open question for approval — see §11.)*

### 7.4 Deal tap funnel event

`src/services/analytics.ts` — add:
```ts
export function trackDealTap(dealId: string, source: "deals_page" | "discover_rail" | "product_dock"): void {
  trackEvent({ name: "deal_tap", properties: { dealId, source } });
}
```
Also expose `dealTap` on the `analytics` const. Consent-gated automatically via `trackEvent` (no-op without grant). Fires in `DealsClient` alongside `POST /api/deals/[id]/tap` and `openStoreLink(url)`.

**No PII in properties** — deal id + source only (matches funnel-event discipline: `signup_submitted`, `product_tap`).

---

## 8. Security checklist

1. URL gate: `isAllowedProductUrl` on every write path (main + admin). Sanitize with `sanitizeProductUrl` before persisting (strips tracking params — but note: coupon codes are query params? **Keep coupon code as its own column, never in the URL**).
2. SSRF/open-redirect: `openStoreLink` already validates; deals reuse it verbatim — no new external-link code path.
3. Rate limits on all four main-app routes (`§4`).
4. Admin: `requireAdminOrResponse` + `rateLimitGuard` (existing proxy-level 120/min) on every route; `logAdminAction` on every mutation.
5. RLS on `Deal` (§3.3); service role only in `apps/admin` server code.
6. Role check server-side (`User.role === 'BRAND'`, reject `SUSPENDED`) — never trust a client-supplied role.
7. Input limits enforced server-side (§5.1); 400 with a structured error, never `.slice()` silently.
8. `interaction_events` insert uses `security invoker` semantics via the existing helper — reuse the existing `record_product_click`-style path, do not invent a new RPC with `security definer` unless required.
9. XSS: React escapes by default; `imageUrl` rendered via `<img src>` with `https:` enforcement; never `dangerouslySetInnerHTML`.
10. Secrets: no new env vars required for Phase 1 (Supabase + existing keys only). If any are added, update `.env.example`, never commit values.

---

## 9. Tests

| Test | File | Covers |
|---|---|---|
| Migration assertions | `src/lib/db/migrations.test.ts` (extend) | `Deal` table declared, `expire_deals` function, `Deal_status_check`, `ProductLink.dealId` column, RLS policy present |
| Deal URL validation | `src/lib/deals.test.ts` (new) | URL gate, price validation, status transition map |
| Rate-limit buckets | extend existing rate-limit tests if present | `DEALS`, `DEAL_TAP`, `DEAL_POST` defined |
| Admin state machine | `apps/admin/src/lib/validate.test.ts` (extend) | `DEAL_STATUSES` + legal transitions |
| E2E | `tests/e2e/deals.spec.ts` (new) | `/deals` renders (empty state without deals), discover chip links to it, brand POST gate rejects non-brand (403), tap endpoint rate-limits |
| Visual | **none added in Phase 1** — new routes aren't in `visual/*.spec.ts-snapshots/`; existing baselines must pass unchanged |

---

## 10. Implementation order (for writing-plans)

1. **Migration** — `202610020001_deals.sql` (table incl. `categoryId`, indexes, RLS, `expire_deals`, `get_deals`, `ProductLink.dealId`) + `migrations.test.ts` assertions.
2. **Shared validation** — `src/lib/deals.ts` (types, validateDealInput, status transition map, DEAL_STATUSES) with unit tests.
3. **Rate limits** — `DEALS`, `DEAL_TAP`, `DEAL_POST` in `src/lib/rate-limit.ts`.
4. **Main API routes** — `src/app/api/deals/*` (list, detail, tap, brand POST).
5. **Analytics** — `trackDealTap` in `src/services/analytics.ts`.
6. **Frontend** — `src/features/deals/*` + `src/app/(main)/deals/*` (grid + category chips) + discover chip/rail entry.
7. **Admin API** — `apps/admin/src/app/api/deals/*` + `DEAL_STATUSES` in validate.ts + notify helper.
8. **Admin UI** — sidebar entry, `/deals` panel page, StatusBadge tones.
9. **E2E** — `tests/e2e/deals.spec.ts`.
10. **Gate** — full completion-gate run (§1 success criteria) + temp-copy build.

Each step lands green (typecheck/lint) before the next.

---

## 11. Decisions (locked 2026-10-04)

1. **Nav = discover-led.** `/deals` reachable via a Deals chip + "Today's deals" rail on `/discover`. No BottomNav/SideNav change → zero visual baselines affected. (A future nav item is a separate change with its own reviewed baseline pass.)
2. **Moderation = queue all brand deals.** Brand POST lands `PENDING_REVIEW` (server-forced, never client-settable); admin approves → `ACTIVE`. No verified-brand auto-publish: no content type bypasses review today, and `isVerified` is an identity badge, not an offer audit.
3. **Product linking = column ships now, wiring deferred to Phase 2.** `ProductLink.dealId` is in migration 1 (cheap now, painful later); the linking API/UI and feed/product-surface joins are Phase 2. `/deals` is complete standalone (`Deal` carries its own title/url/prices/image).
4. **Category chips ship Phase 1 via `Deal.categoryId`** (nullable FK → `Category`, see §3.1/§3.4). Direct-column filter for every deal; no dependency on Decision 3's product links. Category is picked in the post form / set by the reviewer.
5. **Brand self-post lives at `POST /api/deals/new`** (not `POST /api/deals` on the list route) — keeps the cached GET list handler single-method.
6. **Plan artifact:** `docs/superpowers/plans/2026-10-04-deals-discovery.md` (this spec is implemented by that plan; execution per its header).

---

## 12. Explicit non-goals (Phase 1)

- Checkout / cart / payments / affiliate ledger / coupon redemption engine.
- Deal push notifications, deal save/alerts (`saved_product_alerts` is product-scoped).
- Self-service brand signup (`/apply-brand`) — separate feature; deals assume the `role='BRAND'` row exists (admin-created).
- Brand profile management UI (edit `BrandProfile`) — separate feature.
- Deal analytics dashboards beyond the raw `interaction_events` rows + `tapCount`.
