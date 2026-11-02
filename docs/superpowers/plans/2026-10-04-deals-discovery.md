# Deals Discovery Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Ship the Deals discovery system end-to-end: Deal table + RPCs, public/brand/admin APIs, `/deals` frontend, admin panel UI, analytics, tests.

**Architecture:** New `Deal` table (RLS: public reads ACTIVE-in-window, brands CRUD their own) + `ProductLink.dealId` back-reference. Main app uses the user-session client under RLS; admin app uses the service-role client with `requireAdminOrResponse` + `logAdminAction` on every mutation, mirroring the videos feature exactly. Frontend `/deals` at the 960px browse measure, discover-led entry, token-driven `dl-*` CSS.

**Tech Stack:** Next.js 15 App Router, Supabase Postgres (hand-authored migrations), Vitest (unit), Playwright (e2e + visual).

**Specs:**
- `docs/superpowers/specs/2026-10-02-deals-discovery-design.md` (4 decisions locked 2026-10-04)
- Companion: `docs/superpowers/plans/2026-10-04-creator-upload-gate.md` (independent feature, run after or before this plan)

## Global Constraints

- **No Prisma.** Schema = hand-authored files in `supabase/migrations/`, applied via Supabase SQL editor / MCP. Never schema-sync tooling.
- **Design tokens only** — `var(--color-*)`/`var(--space-*)`/`var(--radius-*)` from `src/design-system/tokens.css`. No raw hex in new CSS (existing discover.css literals must not be copied into new files; use tokens).
- **Accent discipline** — one filled accent CTA per surface: `--color-accent-cta` (`#C93E17`) for the "Open deal" button only; `--color-accent` (`#E8491D`) for icons/badges. `#FF6A00` is banned.
- **No custom illustrations** — empty/loading/error states use monochrome Lucide icons + title + body. Enforced by `npm run verify:illustrations`.
- **No comments in TS/TSX code** (SQL migrations may be commented — repo convention).
- **Radius** — cards/buttons `--radius-rmd` (12px); chips/toggles/avatars `--radius-full`.
- **Breakpoints** — 768px and 1024px only. `/deals` is a browse page → 960px measure, grid 2→3→4 columns.
- **No checkout/cart/payments** — external links only via `openStoreLink` from `src/lib/open-store.ts`.
- **Analytics consent-gated** — funnel events only through `trackEvent` in `src/services/analytics.ts`; never PII in properties.
- **Completion gate (mandatory before sign-off):** `npm run typecheck && npm run lint && npm run verify:css && npm run verify:illustrations && npm run verify:tokens && npm run test:visual && npm run test` + `npm run build` in temp copy `C:\Users\venug\AppData\Local\Temp\opencode\buildcheck` + `cd apps/admin && npm run typecheck && npm run lint`. `test:visual` must pass with **ZERO** snapshot updates for this plan (new routes aren't snapshotted; any changed PNG = regression).
- **E2E caveat:** `@getnayi.test` emails are rejected by GoTrue OTP, but `admin.auth.admin.createUser` (used in helpers) works. Deal APIs needing a BRAND user must promote via service-role update, never via UI signup.
- **Dev-server caveat (OneDrive):** if `next dev` 500s with `MODULE_NOT_FOUND` under `.next`, robocopy repo to `C:\Users\venug\AppData\Local\Temp\opencode\dev` (exclude `.next`/`node_modules`/`.git`), junction `node_modules`, run dev there (AGENTS.md deploy notes).

## Review Focus

Inputs/failures the spec implies that no single task's tests fully cover — owner task's test in parentheses:

1. **A deal whose `endsAt` passes between list render and tap** — user taps a stale card; expected: tap rejected (RPC returns false → 404), never counted. (Task 9's tap-404 test exercises the same `record_deal_event` false-return path; Task 1's migration test pins the `deal_in_window` guard into `get_deals`.)
2. **`interaction_events.event_type` CHECK rejects `deal_tap`** — the existing constraint list doesn't include it; tap analytics would 500 in prod only. (Task 1: migration test asserts `'deal_tap'` is in the constraint array.)
3. **Brand POST with `status` field in payload** — client trying to self-publish `ACTIVE`; expected: status forced to `PENDING_REVIEW`, input field ignored. (Task 2: unit test "drops any client-supplied status field"; Task 9 e2e asserts `body.deal.status === "PENDING_REVIEW"`.)
4. **`expire_deals` sweep staleness** — admin list shows ACTIVE past `endsAt` if sweep skipped; public readers must never see it even without sweep (time-filtered RPC). (Task 1: migration test pins `deal_in_window` into `get_deals`; Task 7 admin GET calls sweep first.)
5. **Category chip with no matching deals / unknown `?category=` id** — expected: empty list + visible empty state, HTTP 200, never an error. (Task 9 e2e: "guest sees /deals with empty or grid state" — both states are valid 200 renders; the RPC returns `[]` for an unknown category id.)

---

### Task 1: Migration — Deal table, RPCs, RLS, service-role grants

**Files:**
- Create: `supabase/migrations/202610020001_deals.sql`
- Test: `src/lib/db/migrations.test.ts` (extend)

**Interfaces:**
- Consumes: existing `public."User"`, `public."ProductLink"`, `public."Video"`, `public."Category"`, `public.interaction_events` (CHECK constraint list from `2026-09-28-0006_analytics_tracking.sql:20-23`).
- Produces (relied on by later tasks):
  - Table `public."Deal"` with columns `id text PK`, `brandId text FK→User`, `videoId text FK→Video`, `categoryId text FK→Category`, `title text`, `description text null`, `url text`, `imageUrl text null`, `mrp numeric null`, `salePrice numeric null`, `discountPercent numeric GENERATED STORED`, `couponCode text null`, `status text CHECK ('DRAFT','PENDING_REVIEW','ACTIVE','EXPIRED','ARCHIVED')`, `startsAt/endsAt timestamptz null`, `viewCount/tapCount int default 0`, `createdBy text`, `createdAt/updatedAt timestamptz`.
  - Column `public."ProductLink"."dealId" text FK→Deal on delete set null`.
  - RPC `public.get_deals(p_category text, p_limit int, p_offset int, p_q text) returns table(...)` — STABLE, security invoker, filters `status='ACTIVE'` + time window.
  - RPC `public.expire_deals() returns int` — SECURITY DEFINER, `grant execute to service_role` ONLY.
  - RPC `public.record_deal_event(p_deal_id text, p_kind text) returns boolean` — SECURITY DEFINER, grants to `anon, authenticated`; `p_kind` in `('view','tap')`; bumps the matching counter, inserts `interaction_events` row `(viewer_id, event_type='deal_tap'|'view', target_id=deal id, meta)`; returns false unless deal ACTIVE-in-window.
  - RLS enabled: public SELECT on ACTIVE-in-window; owner (`auth.uid()::text = "brandId"`) SELECT all own / INSERT own (status must be `DRAFT` or `PENDING_REVIEW` in `WITH CHECK`) / UPDATE own in `('DRAFT','PENDING_REVIEW')` / DELETE own in `('DRAFT','PENDING_REVIEW')`.
  - `grant select, insert, update, delete on public."Deal" to service_role;` (admin API needs it; mirrors `grant_service_role_admin_tables`).
  - CHECK constraint on `interaction_events.event_type` RE-CREATED to include `'deal_tap'`.

- [ ] **Step 1: Write the failing migration test**

Append to `src/lib/db/migrations.test.ts`:

```ts
describe("deals migration", () => {
  it("creates the Deal table with the status check", () => {
    expect(allMigrations()).toMatch(/create table if not exists public\."Deal"/i);
    expect(allMigrations()).toMatch(
      /Deal_status_check.*\('DRAFT','PENDING_REVIEW','ACTIVE','EXPIRED','ARCHIVED'\)/s
    );
  });

  it("links ProductLink back to Deal", () => {
    expect(allMigrations()).toMatch(/add column if not exists "dealId" text references public\."Deal"/i);
  });

  it("declares expire_deals and get_deals", () => {
    expect(allMigrations()).toMatch(/create or replace function public\.expire_deals\s*\(/i);
    expect(allMigrations()).toMatch(/create or replace function public\.get_deals\s*\(/i);
  });

  it("adds deal_tap to the interaction_events event type constraint", () => {
    expect(allMigrations()).toMatch(/'deal_tap'/);
  });

  it("grants Deal table access to service_role", () => {
    expect(allMigrations()).toMatch(/grant select, insert, update, delete on public\."Deal" to service_role/i);
  });

  it("time-filters get_deals through deal_in_window (fresh without the sweep)", () => {
    expect(allMigrations()).toMatch(/where public\.deal_in_window\(d\.status, d\."startsAt", d\."endsAt"\)/);
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run src/lib/db/migrations.test.ts`
Expected: FAIL (5 new tests — no `Deal` in migrations yet).

- [ ] **Step 3: Write the migration**

Create `supabase/migrations/202610020001_deals.sql`:

```sql
-- 202610020001_deals.sql — Deals discovery (spec: docs/superpowers/specs/2026-10-02-deals-discovery-design.md)
--
-- 1. Deal table (status machine, generated discount, RLS).
-- 2. ProductLink.dealId back-reference (video product tags can point at a deal).
-- 3. get_deals(): public read, ACTIVE + time-window filtered (fresh without sweep).
-- 4. expire_deals(): sweep for admin surfaces (service_role only).
-- 5. record_deal_event(): counter + interaction_events ledger for view/tap.
-- 6. interaction_events.event_type += 'deal_tap'.
--
-- Rollback:
--   drop function public.record_deal_event(text, text);
--   drop function public.expire_deals();
--   drop function public.get_deals(text, int, int, text);
--   alter table public.interaction_events drop constraint if exists interaction_events_event_type_check;
--   -- restore the previous constraint list from 2026-09-28-0006_analytics_tracking.sql
--   alter table public."ProductLink" drop column if exists "dealId";
--   drop table if exists public."Deal";

-- 1. Table -------------------------------------------------------------

create table if not exists public."Deal" (
  id              text primary key default gen_random_uuid()::text,
  "brandId"       text not null references public."User"(id) on delete cascade,
  "videoId"       text references public."Video"(id) on delete set null,
  "categoryId"    text references public."Category"(id) on delete set null,
  title           text not null,
  description     text,
  url             text not null,
  "imageUrl"      text,
  "mrp"           numeric,
  "salePrice"     numeric,
  "discountPercent" numeric generated always as (
                    case when "mrp" is not null and "salePrice" is not null
                          and "mrp" > 0 and "salePrice" < "mrp"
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
  constraint "Deal_title_check" check (char_length(title) between 3 and 80),
  constraint "Deal_price_check" check (("mrp" is null or "mrp" >= 0) and ("salePrice" is null or "salePrice" >= 0)),
  constraint "Deal_dates_check" check ("endsAt" is null or "startsAt" is null or "endsAt" > "startsAt")
);

create index if not exists "Deal_status_endsAt_idx" on public."Deal" (status, "endsAt");
create index if not exists "Deal_brandId_idx" on public."Deal" ("brandId");
create index if not exists "Deal_createdAt_idx" on public."Deal" ("createdAt" desc);
create index if not exists "Deal_categoryId_idx" on public."Deal" ("categoryId");
create index if not exists "Deal_title_trgm_idx" on public."Deal" using gin (title gin_trgm_ops);

create or replace function public.deal_in_window(p_status text, p_starts timestamptz, p_ends timestamptz)
returns boolean
language sql
immutable
as $$
  select p_status = 'ACTIVE'
    and (p_starts is null or p_starts <= now())
    and (p_ends is null or p_ends > now());
$$;

-- 2. ProductLink back-reference ---------------------------------------

alter table public."ProductLink"
  add column if not exists "dealId" text references public."Deal"(id) on delete set null;

create index if not exists "ProductLink_dealId_idx" on public."ProductLink" ("dealId");

-- 3. Public read RPC ---------------------------------------------------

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
security invoker
set search_path to 'public', 'pg_temp'
as $$
  select d.id, d."brandId", d.title, d.description, d.url, d."imageUrl",
         d."mrp", d."salePrice", d."discountPercent", d."couponCode",
         d."endsAt", d."viewCount", d."tapCount", d."createdAt",
         u.name, u.username, u.image, u."isVerified"
  from public."Deal" d
  join public."User" u on u.id = d."brandId"
  where public.deal_in_window(d.status, d."startsAt", d."endsAt")
    and (p_category is null or d."categoryId" = p_category)
    and (p_q is null or d.title ilike '%' || p_q || '%')
  order by d."createdAt" desc
  limit least(greatest(coalesce(p_limit, 24), 1), 60)
  offset greatest(coalesce(p_offset, 0), 0);
$$;

-- 4. Admin sweep -------------------------------------------------------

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

-- 5. View/tap ledger ---------------------------------------------------

create or replace function public.record_deal_event(p_deal_id text, p_kind text)
returns boolean
language plpgsql
security definer
set search_path to 'public', 'pg_temp'
as $$
declare
  v_uid text;
  v_ok boolean := false;
begin
  if p_deal_id is null or p_kind not in ('view', 'tap') then
    return false;
  end if;

  update public."Deal"
     set "viewCount" = "viewCount" + case when p_kind = 'view' then 1 else 0 end,
         "tapCount"  = "tapCount"  + case when p_kind = 'tap' then 1 else 0 end,
         "updatedAt" = "updatedAt"
   where id = p_deal_id
     and public.deal_in_window(status, "startsAt", "endsAt");
  get diagnostics v_ok = row_count;

  if not v_ok then
    return false;
  end if;

  begin
    v_uid := auth.uid()::text;
  exception when others then
    v_uid := null;
  end;

  insert into public.interaction_events (viewer_id, event_type, target_id, meta)
  values (v_uid, case when p_kind = 'tap' then 'deal_tap' else 'view' end,
          p_deal_id, jsonb_build_object('kind', p_kind, 'at', now()));

  return true;
end $$;

grant execute on function public.record_deal_event(text, text) to anon, authenticated;

-- 6. event_type constraint gains deal_tap ------------------------------

alter table public.interaction_events
  drop constraint if exists interaction_events_event_type_check;
alter table public.interaction_events
  add constraint interaction_events_event_type_check check (event_type = any (array[
    'view','like','save','share','comment','follow','product_open','store_click',
    'referral_visit','progress','profile_visit','product_impression','deal_tap'
  ]));

-- 7. RLS ---------------------------------------------------------------

alter table public."Deal" enable row level security;

drop policy if exists "Deal_read_active" on public."Deal";
create policy "Deal_read_active" on public."Deal"
  for select using (public.deal_in_window(status, "startsAt", "endsAt"));

drop policy if exists "Deal_read_own" on public."Deal";
create policy "Deal_read_own" on public."Deal"
  for select using (auth.uid()::text = "brandId");

drop policy if exists "Deal_insert_own" on public."Deal";
create policy "Deal_insert_own" on public."Deal"
  for insert with check (
    auth.uid()::text = "brandId"
    and status in ('DRAFT','PENDING_REVIEW')
    and char_length(title) between 3 and 80
  );

drop policy if exists "Deal_update_own" on public."Deal";
create policy "Deal_update_own" on public."Deal"
  for update using (
    auth.uid()::text = "brandId" and status in ('DRAFT','PENDING_REVIEW')
  );

drop policy if exists "Deal_delete_own" on public."Deal";
create policy "Deal_delete_own" on public."Deal"
  for delete using (
    auth.uid()::text = "brandId" and status in ('DRAFT','PENDING_REVIEW')
  );

grant select, insert, update, delete on public."Deal" to service_role;
```

- [ ] **Step 4: Run test to verify it passes**

Run: `npx vitest run src/lib/db/migrations.test.ts`
Expected: PASS (all prior + 5 new).

- [ ] **Step 5: Apply the migration to the live project**

Run the file's SQL via the Supabase MCP SQL execution tool (or Supabase SQL editor). Verify success by listing migrations / selecting `public."Deal"` columns. If `gin_trgm_ops` index creation fails (pg_trgm missing), run `create extension if not exists pg_trgm;` first and retry the index only.

- [ ] **Step 6: Commit**

```bash
git add supabase/migrations/202610020001_deals.sql src/lib/db/migrations.test.ts
git commit -m "feat(deals): Deal table, RPCs, RLS and deal_tap event type"
```

---

### Task 2: Shared validation — `src/lib/deals.ts`

**Files:**
- Create: `src/lib/deals.ts`
- Test: `src/lib/deals.test.ts`

**Interfaces:**
- Consumes: `isAllowedProductUrl`, `sanitizeProductUrl` from `src/lib/product-url.ts`.
- Produces (relied on by Task 5 API):
  - `export type DealStatus = "DRAFT" | "PENDING_REVIEW" | "ACTIVE" | "EXPIRED" | "ARCHIVED";`
  - `export type NormalizedDealInput = { title: string; description: string | null; url: string; imageUrl: string | null; mrp: number | null; salePrice: number | null; couponCode: string | null; startsAt: string | null; endsAt: string | null; categoryId: string | null; videoId: string | null; };`
  - `export function validateDealInput(raw: unknown): { ok: true; value: NormalizedDealInput } | { ok: false; error: string };`
  - `export function dealStatusTransitionOk(from: DealStatus, to: DealStatus): boolean;`
  - `export const DEAL_TRANSITIONS: Record<DealStatus, readonly DealStatus[]>;`

- [ ] **Step 1: Write the failing tests**

Create `src/lib/deals.test.ts`:

```ts
import { describe, it, expect } from "vitest";
import { validateDealInput, dealStatusTransitionOk, DEAL_TRANSITIONS } from "./deals";

const valid = {
  title: "Wireless earbuds at 40% off",
  url: "https://www.amazon.in/dp/B0TEST123",
  description: "Limited time only",
  imageUrl: "https://cdn.getnayi.com/deal.jpg",
  mrp: 4999,
  salePrice: 2999,
  couponCode: "GET40",
  startsAt: "2026-10-05T00:00:00.000Z",
  endsAt: "2026-10-20T00:00:00.000Z",
  categoryId: "cat-1",
  videoId: null,
};

describe("validateDealInput", () => {
  it("accepts a valid deal and normalizes fields", () => {
    const r = validateDealInput(valid);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.value.title).toBe("Wireless earbuds at 40% off");
    expect(r.value.mrp).toBe(4999);
    expect(r.value.salePrice).toBe(2999);
    expect(r.value.endsAt).toBe("2026-10-20T00:00:00.000Z");
  });

  it("drops any client-supplied status field (server forces PENDING_REVIEW)", () => {
    const r = validateDealInput({ ...valid, status: "ACTIVE", role: "ADMIN" });
    expect(r.ok).toBe(true);
    expect(Object.keys((r as { value: object }).value)).not.toContain("status");
  });

  it("rejects non-marketplace http urls", () => {
    expect(validateDealInput({ ...valid, url: "http://evil.example/deal" }).ok).toBe(false);
    expect(validateDealInput({ ...valid, url: "https://evil.example/deal" }).ok).toBe(false);
    expect(validateDealInput({ ...valid, url: "https://shop.example.com" }).ok).toBe(false);
  });

  it("accepts an approved marketplace url", () => {
    expect(validateDealInput({ ...valid, url: "https://www.flipkart.com/p/itm/abc" }).ok).toBe(true);
  });

  it("rejects title outside 3-80 chars", () => {
    expect(validateDealInput({ ...valid, title: "ab" }).ok).toBe(false);
    expect(validateDealInput({ ...valid, title: "x".repeat(81) }).ok).toBe(false);
  });

  it("rejects salePrice >= mrp when both present", () => {
    expect(validateDealInput({ ...valid, salePrice: 4999 }).ok).toBe(false);
    expect(validateDealInput({ ...valid, salePrice: 5999 }).ok).toBe(false);
    expect(validateDealInput({ ...valid, mrp: null, salePrice: 2999 }).ok).toBe(true);
  });

  it("rejects endsAt not after startsAt", () => {
    expect(
      validateDealInput({ ...valid, endsAt: "2026-10-04T00:00:00.000Z" }).ok
    ).toBe(false);
  });

  it("caps endsAt at 365 days out", () => {
    expect(
      validateDealInput({ ...valid, endsAt: "2028-01-01T00:00:00.000Z" }).ok
    ).toBe(false);
  });

  it("rejects coupon codes outside [A-Za-z0-9_-]{1,32}", () => {
    expect(validateDealInput({ ...valid, couponCode: "BAD CODE!" }).ok).toBe(false);
    expect(validateDealInput({ ...valid, couponCode: null }).ok).toBe(true);
  });

  it("requires title and url", () => {
    expect(validateDealInput({}).ok).toBe(false);
    expect(validateDealInput({ ...valid, url: undefined }).ok).toBe(false);
  });
});

describe("status transitions", () => {
  it("matches the spec state machine", () => {
    expect(dealStatusTransitionOk("DRAFT", "PENDING_REVIEW")).toBe(true);
    expect(dealStatusTransitionOk("DRAFT", "ARCHIVED")).toBe(true);
    expect(dealStatusTransitionOk("DRAFT", "ACTIVE")).toBe(false);
    expect(dealStatusTransitionOk("PENDING_REVIEW", "ACTIVE")).toBe(true);
    expect(dealStatusTransitionOk("PENDING_REVIEW", "DRAFT")).toBe(true);
    expect(dealStatusTransitionOk("PENDING_REVIEW", "ARCHIVED")).toBe(true);
    expect(dealStatusTransitionOk("ACTIVE", "EXPIRED")).toBe(true);
    expect(dealStatusTransitionOk("ACTIVE", "ARCHIVED")).toBe(true);
    expect(dealStatusTransitionOk("ACTIVE", "DRAFT")).toBe(false);
    expect(dealStatusTransitionOk("EXPIRED", "ACTIVE")).toBe(true);
    expect(dealStatusTransitionOk("EXPIRED", "ARCHIVED")).toBe(true);
    expect(dealStatusTransitionOk("ARCHIVED", "ACTIVE")).toBe(false);
    expect(dealStatusTransitionOk("ARCHIVED", "DRAFT")).toBe(false);
  });

  it("has no transition out of ARCHIVED", () => {
    expect(DEAL_TRANSITIONS.ARCHIVED).toHaveLength(0);
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run src/lib/deals.test.ts`
Expected: FAIL — module `./deals` not found.

- [ ] **Step 3: Write the implementation**

Create `src/lib/deals.ts`:

```ts
import { isAllowedProductUrl, sanitizeProductUrl } from "@/lib/product-url";

export type DealStatus = "DRAFT" | "PENDING_REVIEW" | "ACTIVE" | "EXPIRED" | "ARCHIVED";

export type NormalizedDealInput = {
  title: string;
  description: string | null;
  url: string;
  imageUrl: string | null;
  mrp: number | null;
  salePrice: number | null;
  couponCode: string | null;
  startsAt: string | null;
  endsAt: string | null;
  categoryId: string | null;
  videoId: string | null;
};

export const DEAL_TRANSITIONS: Record<DealStatus, readonly DealStatus[]> = {
  DRAFT: ["PENDING_REVIEW", "ARCHIVED"],
  PENDING_REVIEW: ["ACTIVE", "DRAFT", "ARCHIVED"],
  ACTIVE: ["EXPIRED", "ARCHIVED"],
  EXPIRED: ["ACTIVE", "ARCHIVED"],
  ARCHIVED: [],
};

const STATUSES = new Set<string>(Object.keys(DEAL_TRANSITIONS));
const COUPON_RE = /^[A-Za-z0-9_-]{1,32}$/;
const MAX_ENDS_MS = 365 * 24 * 60 * 60 * 1000;

export function isDealStatus(value: unknown): value is DealStatus {
  return typeof value === "string" && STATUSES.has(value);
}

export function dealStatusTransitionOk(from: DealStatus, to: DealStatus): boolean {
  return DEAL_TRANSITIONS[from].includes(to);
}

function str(value: unknown): string | null {
  return typeof value === "string" && value.trim().length > 0 ? value.trim() : null;
}

function num(value: unknown): number | null {
  if (value === null || value === undefined || value === "") return null;
  const n = Number(value);
  return Number.isFinite(n) ? n : NaN;
}

function isoDate(value: unknown): string | null {
  const s = str(value);
  if (!s) return null;
  const t = Date.parse(s);
  return Number.isNaN(t) ? null : new Date(t).toISOString();
}

export function validateDealInput(
  raw: unknown
): { ok: true; value: NormalizedDealInput } | { ok: false; error: string } {
  if (typeof raw !== "object" || raw === null) {
    return { ok: false, error: "Invalid payload" };
  }
  const input = raw as Record<string, unknown>;

  const title = str(input.title);
  if (!title || title.length < 3 || title.length > 80) {
    return { ok: false, error: "Title must be 3-80 characters" };
  }

  const rawUrl = str(input.url);
  if (!rawUrl) return { ok: false, error: "Deal url is required" };
  const url = sanitizeProductUrl(rawUrl);
  if (!url || !isAllowedProductUrl(url)) {
    return { ok: false, error: "Deal url must be an approved store link" };
  }

  const description = str(input.description);
  if (description && description.length > 500) {
    return { ok: false, error: "Description must be 500 characters or fewer" };
  }

  const imageUrlRaw = str(input.imageUrl);
  if (imageUrlRaw) {
    try {
      const parsed = new URL(imageUrlRaw);
      if (parsed.protocol !== "https:") throw new Error("scheme");
    } catch {
      return { ok: false, error: "Image url must be https" };
    }
  }

  const mrp = num(input.mrp);
  const salePrice = num(input.salePrice);
  if (Number.isNaN(mrp) || Number.isNaN(salePrice)) {
    return { ok: false, error: "Prices must be numbers" };
  }
  if (mrp !== null && mrp < 0) return { ok: false, error: "Price cannot be negative" };
  if (salePrice !== null && salePrice < 0) return { ok: false, error: "Price cannot be negative" };
  if (mrp !== null && salePrice !== null && salePrice >= mrp) {
    return { ok: false, error: "Sale price must be below MRP" };
  }

  const coupon = str(input.couponCode);
  if (coupon && !COUPON_RE.test(coupon)) {
    return { ok: false, error: "Coupon code may only contain letters, numbers, - and _" };
  }

  const startsAt = isoDate(input.startsAt);
  const endsAt = isoDate(input.endsAt);
  if (input.startsAt && startsAt === null) return { ok: false, error: "Invalid start date" };
  if (input.endsAt && endsAt === null) return { ok: false, error: "Invalid end date" };
  if (startsAt && endsAt && Date.parse(endsAt) <= Date.parse(startsAt)) {
    return { ok: false, error: "End date must be after start date" };
  }
  if (endsAt && Date.parse(endsAt) - Date.now() > MAX_ENDS_MS) {
    return { ok: false, error: "Deal cannot run for more than a year" };
  }

  const categoryId = str(input.categoryId);
  const videoId = str(input.videoId);

  return {
    ok: true,
    value: {
      title,
      description,
      url,
      imageUrl: imageUrlRaw,
      mrp,
      salePrice,
      couponCode: coupon,
      startsAt,
      endsAt,
      categoryId,
      videoId,
    },
  };
}
```

- [ ] **Step 4: Run test to verify it passes**

Run: `npx vitest run src/lib/deals.test.ts`
Expected: PASS (12 tests).

- [ ] **Step 5: Commit**

```bash
git add src/lib/deals.ts src/lib/deals.test.ts
git commit -m "feat(deals): shared deal input validation and status state machine"
```

---

### Task 3: Rate-limit buckets

**Files:**
- Modify: `src/lib/rate-limit.ts` (append after line 83, the `BILLING_STATUS` export)

**Interfaces:**
- Produces: `DEALS`, `DEAL_TAP`, `DEAL_POST` — exact shapes `{ limit: number; windowMs: number }`, used by Task 4 routes.

- [ ] **Step 1: Add the buckets**

```ts
// Deals — reads are shareable, taps are per-viewer interaction, posts are
// brand creation attempts (tight: a real brand posts a handful per hour).
export const DEALS = { limit: 30, windowMs: 60_000 } as const;
export const DEAL_TAP = { limit: 20, windowMs: 60_000 } as const;
export const DEAL_POST = { limit: 10, windowMs: 3_600_000 } as const;
```

- [ ] **Step 2: Typecheck**

Run: `npm run typecheck`
Expected: PASS.

- [ ] **Step 3: Commit**

```bash
git add src/lib/rate-limit.ts
git commit -m "feat(deals): rate-limit buckets for deal reads, taps and posts"
```

---

### Task 4: Main app API — list, detail, tap

**Files:**
- Create: `src/app/api/deals/route.ts`
- Create: `src/app/api/deals/[id]/route.ts`
- Create: `src/app/api/deals/[id]/tap/route.ts`

**Interfaces:**
- Consumes: `createClient` (`src/lib/supabase/server.ts`), `DEALS`/`DEAL_TAP` + `ipKey`/`rateLimit`/`rateLimitedResponse` (`src/lib/rate-limit.ts`), RPCs from Task 1 (`get_deals`, `record_deal_event`), `applyHeaders`/`noStoreHeaders` (`src/lib/http.ts`).
- Produces (consumed by Task 6/8 frontend + tests):
  - `GET /api/deals?category=&limit=&offset=&q=` → `200 { items: DealCard[], total: number }`
  - `GET /api/deals/:id` → `200 { deal: DealCard & { videoId, createdAt, products: { id, title, url, imageUrl, price }[] } }` | `404`
  - `POST /api/deals/:id/tap` → `200 { ok: true, tapCount: number }` | `404` (unknown or out-of-window) | `429`
  - `DealCard = { id, title, description, url, imageUrl, mrp, salePrice, discountPercent, couponCode, endsAt, viewCount, tapCount, createdAt, brand: { id, name, username, image, verified } }`

- [ ] **Step 1: Write `GET /api/deals` (list)**

Create `src/app/api/deals/route.ts`:

```ts
import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { DEALS, ipKey, rateLimit, rateLimitedResponse } from "@/lib/rate-limit";

export async function GET(request: NextRequest) {
  const rl = await rateLimit({ key: `deals:list:ip:${ipKey(request)}`, ...DEALS });
  if (!rl.ok) return rateLimitedResponse(rl.retryAfterMs ?? DEALS.windowMs);

  const { searchParams } = new URL(request.url);
  const category = searchParams.get("category");
  const q = searchParams.get("q");
  const limit = Number.parseInt(searchParams.get("limit") ?? "24", 10);
  const offset = Number.parseInt(searchParams.get("offset") ?? "0", 10);

  const supabase = await createClient();
  const { data, error } = await supabase.rpc("get_deals", {
    p_category: category && category.length <= 64 ? category : null,
    p_limit: Number.isFinite(limit) ? limit : 24,
    p_offset: Number.isFinite(offset) ? offset : 0,
    p_q: q && q.length <= 80 ? q : null,
  });

  if (error) {
    console.error("[deals] get_deals failed:", error.message);
    return NextResponse.json({ error: "Failed to load deals" }, { status: 500 });
  }

  const rows = (data ?? []) as Array<Record<string, unknown>>;
  const items = rows.map((r) => ({
    id: r.id,
    title: r.title,
    description: r.description ?? null,
    url: r.url,
    imageUrl: r.imageUrl ?? null,
    mrp: r.mrp ?? null,
    salePrice: r.salePrice ?? null,
    discountPercent: r.discountPercent ?? null,
    couponCode: r.couponCode ?? null,
    endsAt: r.endsAt ?? null,
    viewCount: r.viewCount ?? 0,
    tapCount: r.tapCount ?? 0,
    createdAt: r.createdAt,
    brand: {
      id: r.brandId,
      name: r.brand_name ?? "Brand",
      username: r.brand_username ?? "",
      image: r.brand_image ?? null,
      verified: Boolean(r.brand_verified),
    },
  }));

  return NextResponse.json(
    { items, total: items.length },
    { headers: { "Cache-Control": "public, s-maxage=60, stale-while-revalidate=300" } }
  );
}
```

- [ ] **Step 2: Write `GET /api/deals/[id]` (detail)**

Create `src/app/api/deals/[id]/route.ts`:

```ts
import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { DEALS, ipKey, rateLimit, rateLimitedResponse } from "@/lib/rate-limit";

export async function GET(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const rl = await rateLimit({ key: `deals:detail:ip:${ipKey(request)}`, ...DEALS });
  if (!rl.ok) return rateLimitedResponse(rl.retryAfterMs ?? DEALS.windowMs);

  const { id } = await params;
  if (!id || id.length > 64) {
    return NextResponse.json({ error: "Invalid deal id" }, { status: 400 });
  }

  const supabase = await createClient();
  const { data: deal, error } = await supabase
    .from("Deal")
    .select(`
      id, "brandId", "videoId", title, description, url, "imageUrl",
      "mrp", "salePrice", "discountPercent", "couponCode",
      "startsAt", "endsAt", "viewCount", "tapCount", "createdAt",
      brand:User!Deal_brandId_fkey(id, name, username, image, "isVerified"),
      products:ProductLink(id, title, url, "imageUrl", price)
    `)
    .eq("id", id)
    .maybeSingle();

  if (error) {
    console.error("[deals] detail failed:", error.message);
    return NextResponse.json({ error: "Failed to load deal" }, { status: 500 });
  }
  if (!deal) return NextResponse.json({ error: "Deal not found" }, { status: 404 });

  void supabase
    .rpc("record_deal_event", { p_deal_id: id, p_kind: "view" })
    .then(({ error }: { error: { message: string } | null }) => {
      if (error) console.error("[deals] view count failed:", error.message);
    });

  const row = deal as Record<string, unknown> & {
    brand?: Array<Record<string, unknown>> | Record<string, unknown>;
    products?: Array<Record<string, unknown>>;
  };
  const brand = Array.isArray(row.brand) ? row.brand[0] : row.brand;

  return NextResponse.json(
    {
      deal: {
        id: row.id,
        title: row.title,
        description: row.description ?? null,
        url: row.url,
        imageUrl: row.imageUrl ?? null,
        mrp: row.mrp ?? null,
        salePrice: row.salePrice ?? null,
        discountPercent: row.discountPercent ?? null,
        couponCode: row.couponCode ?? null,
        endsAt: row.endsAt ?? null,
        viewCount: row.viewCount ?? 0,
        tapCount: row.tapCount ?? 0,
        createdAt: row.createdAt,
        videoId: row.videoId ?? null,
        brand: {
          id: brand?.id ?? row.brandId,
          name: (brand?.name as string) ?? "Brand",
          username: (brand?.username as string) ?? "",
          image: (brand?.image as string | null) ?? null,
          verified: Boolean(brand?.isVerified),
        },
        products: (row.products ?? []).map((p) => ({
          id: p.id,
          title: p.title,
          url: p.url,
          imageUrl: p.imageUrl ?? null,
          price: p.price ?? null,
        })),
      },
    },
    { headers: { "Cache-Control": "no-store, private" } }
  );
}
```

- [ ] **Step 3: Write `POST /api/deals/[id]/tap`**

Create `src/app/api/deals/[id]/tap/route.ts`:

```ts
import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { DEAL_TAP, ipKey, rateLimit, rateLimitedResponse } from "@/lib/rate-limit";

export async function POST(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const rl = await rateLimit({ key: `deals:tap:ip:${ipKey(request)}`, ...DEAL_TAP });
  if (!rl.ok) return rateLimitedResponse(rl.retryAfterMs ?? DEAL_TAP.windowMs);

  const { id } = await params;
  if (!id || id.length > 64) {
    return NextResponse.json({ error: "Invalid deal id" }, { status: 400 });
  }

  const supabase = await createClient();
  const { data, error } = await supabase.rpc("record_deal_event", {
    p_deal_id: id,
    p_kind: "tap",
  });

  if (error) {
    console.error("[deals] tap failed:", error.message);
    return NextResponse.json({ error: "Failed to record tap" }, { status: 500 });
  }
  if (data !== true) {
    return NextResponse.json({ error: "Deal not found" }, { status: 404 });
  }

  const { data: row } = await supabase
    .from("Deal")
    .select('"tapCount"')
    .eq("id", id)
    .maybeSingle();

  return NextResponse.json(
    { ok: true, tapCount: (row as { tapCount?: number } | null)?.tapCount ?? 0 },
    { headers: { "Cache-Control": "no-store" } }
  );
}
```

- [ ] **Step 4: Typecheck + lint**

Run: `npm run typecheck && npm run lint`
Expected: PASS.

- [ ] **Step 5: Manual smoke (dev server running)**

Run:
```powershell
curl.exe -s http://localhost:3000/api/deals
curl.exe -s -X POST http://localhost:3000/api/deals/does-not-exist/tap
```
Expected: `{"items":[],"total":0}` (or seeded deals); tap → `404`. Rapid-fire the tap 25× → at least one `429`.

- [ ] **Step 6: Commit**

```bash
git add src/app/api/deals
git commit -m "feat(deals): public list, detail and tap APIs"
```

---

### Task 5: Brand self-post API

**Files:**
- Create: `src/app/api/deals/new/route.ts`

**Interfaces:**
- Consumes: `requireAuth` (`src/lib/session.ts` — returns user incl. `role`), `validateDealInput` (Task 2), `DEAL_POST` (Task 3), RLS `Deal_insert_own`.
- Produces: `POST /api/deals/new` → `201 { deal: { id, status: "PENDING_REVIEW" } }` | `400 { error }` | `401` | `403` (role not BRAND) | `429`.

- [ ] **Step 1: Write the route**

Create `src/app/api/deals/new/route.ts`:

```ts
import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { requireAuth } from "@/lib/session";
import { validateDealInput } from "@/lib/deals";
import { DEAL_POST, ipKey, rateLimit, rateLimitedResponse } from "@/lib/rate-limit";

export async function POST(request: NextRequest) {
  try {
    const ip = ipKey(request);
    const rlUser = await rateLimit({ key: `deals:post:ip:${ip}`, ...DEAL_POST });
    if (!rlUser.ok) return rateLimitedResponse(rlUser.retryAfterMs ?? DEAL_POST.windowMs);

    const user = await requireAuth();
    const rl = await rateLimit({ key: `deals:post:user:${user.id}`, ...DEAL_POST });
    if (!rl.ok) return rateLimitedResponse(rl.retryAfterMs ?? DEAL_POST.windowMs);

    if (user.role !== "BRAND") {
      return NextResponse.json({ error: "Only brand accounts can post deals" }, { status: 403 });
    }

    const body = await request.json().catch(() => null);
    const parsed = validateDealInput(body);
    if (!parsed.ok) {
      return NextResponse.json({ error: parsed.error }, { status: 400 });
    }

    const supabase = await createClient();
    const { data, error } = await supabase
      .from("Deal")
      .insert({
        "brandId": user.id,
        "createdBy": user.id,
        status: "PENDING_REVIEW",
        ...parsed.value,
      })
      .select("id, status")
      .single();

    if (error) {
      console.error("[deals] brand insert failed:", error.message);
      return NextResponse.json({ error: "Failed to create deal" }, { status: 500 });
    }

    return NextResponse.json({ deal: data }, { status: 201 });
  } catch (err) {
    if (err instanceof Error && err.message === "Unauthorized") {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    console.error("[deals] post error:", err);
    return NextResponse.json({ error: "Failed to create deal" }, { status: 500 });
  }
}
```

Note: the endpoint lives at `/api/deals/new` (not `/api/deals` POST) to avoid colliding with the `GET` list's dynamic-segment assumptions — `[id]` never equals `new` for a valid id because ids are 32-char hex.

- [ ] **Step 2: Typecheck + lint**

Run: `npm run typecheck && npm run lint`
Expected: PASS.

- [ ] **Step 3: Manual smoke**

```powershell
curl.exe -s -X POST http://localhost:3000/api/deals/new -H "Content-Type: application/json" -d '{\"title\":\"x\"}'
```
Expected: `401` (no session). With a BRAND session (from Task 8 helper): `201` and status `PENDING_REVIEW`; payload containing `"status":"ACTIVE"` is ignored (insert still `PENDING_REVIEW`).

- [ ] **Step 4: Commit**

```bash
git add src/app/api/deals/new/route.ts
git commit -m "feat(deals): brand self-post API gated to role=BRAND"
```

---

### Task 6: Analytics + frontend `/deals`

**Files:**
- Modify: `src/services/analytics.ts` (add `trackDealTap`, export on `analytics` const)
- Create: `src/features/deals/loadDeals.ts`
- Create: `src/features/deals/deals.css`
- Create: `src/features/deals/DealsClient.tsx`
- Create: `src/app/(main)/deals/page.tsx`
- Create: `src/app/(main)/deals/loading.tsx`
- Modify: `src/features/discover/loadDiscover.ts` (add `hasDeals` count)
- Modify: `src/features/discover/DiscoverNext.tsx` (Deals entry button)

**Interfaces:**
- Consumes: `GET /api/deals` (Task 4), `openStoreLink` (`src/lib/open-store.ts`), `OptimizedImage` (`src/components/ui/OptimizedImage` — verify exact import path in repo before use), discover's `dc-*` row markup as visual reference (do NOT import its CSS into deals files; `deals.css` is standalone with `dl-*` prefix).
- Produces: route `/deals`; `trackDealTap(dealId: string, source: "deals_page" | "discover_entry"): void`.

- [ ] **Step 1: Add `trackDealTap` to analytics**

In `src/services/analytics.ts`, after `trackFirstWatch` (line ~124), add:

```ts
export function trackDealTap(dealId: string, source: "deals_page" | "discover_entry"): void {
  trackEvent({ name: "deal_tap", properties: { dealId, source } });
}
```

And add `dealTap: trackDealTap,` to the exported `analytics` object (after `firstWatch`).

- [ ] **Step 2: Server loader**

Create `src/features/deals/loadDeals.ts`:

```ts
import "server-only";
import { createClient } from "@/lib/supabase/server";
import { getCurrentUser } from "@/lib/session";
import { cachedJson } from "@/lib/redis";
import { withTimeout } from "@/lib/with-timeout";

export type DealCategory = { id: string; name: string };

export type LoadedDeals = {
  items: Array<Record<string, unknown>>;
  categories: DealCategory[];
  hasDeals: boolean;
};

async function fetchDeals(supabase: Awaited<ReturnType<typeof createClient>>): Promise<LoadedDeals> {
  const [deals, cats] = await Promise.all([
    withTimeout(supabase.rpc("get_deals", { p_category: null, p_limit: 24, p_offset: 0, p_q: null }), 8000),
    withTimeout(
      supabase.from("Category").select("id, name").order("name", { ascending: true }).limit(12),
      8000
    ),
  ]);
  if (deals.error) throw deals.error;
  if (cats.error) throw cats.error;
  const items = (deals.data ?? []) as Array<Record<string, unknown>>;
  return {
    items,
    categories: (cats.data ?? []) as DealCategory[],
    hasDeals: items.length > 0,
  };
}

export async function loadDeals(): Promise<LoadedDeals> {
  const supabase = await createClient();
  let user = null;
  try {
    user = await getCurrentUser(supabase);
  } catch (error) {
    console.error("Deals user resolve error:", error);
    user = null;
  }
  if (user) return fetchDeals(supabase);
  return cachedJson("deals:v1", 120, () => fetchDeals(supabase));
}
```

- [ ] **Step 3: CSS**

Create `src/features/deals/deals.css` — token-driven, `dl-` prefix, mirroring the structure of the discover stylesheet (shell/topbar/cats/section/empty) but using **tokens only**:

```css
.dl-root {
  --dl-bg: var(--color-bg);
  --dl-surface: var(--color-surface);
  --dl-surface-2: var(--color-surface2);
  --dl-ink: var(--color-ink);
  --dl-ink-2: var(--color-ink2);
  --dl-ink-3: var(--color-ink3);
  --dl-line: var(--color-line);
  --dl-accent: var(--color-accent);
  --dl-accent-cta: var(--color-accent-cta);
  --dl-accent-ink: var(--color-accent-ink);
  --dl-accent-soft: var(--color-accent-soft);
  --dl-radius: var(--radius-rmd);
  --dl-pill: var(--radius-full);
  --dl-font: var(--font-geist-sans), ui-sans-serif, system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
  background: var(--dl-bg);
  color: var(--dl-ink);
  font-family: var(--dl-font);
  -webkit-font-smoothing: antialiased;
  min-height: 100dvh;
  padding-bottom: calc(76px + env(safe-area-inset-bottom));
}
.dl-root * { box-sizing: border-box; }
.dl-root button { font-family: inherit; }
.dl-root a { color: inherit; text-decoration: none; }
.dl-root :focus-visible { outline: 2px solid var(--color-line-strong); outline-offset: 2px; }

.dl-shell { max-width: 960px; margin: 0 auto; padding: 0 16px; }

.dl-topbar {
  position: sticky; top: 0; z-index: 30;
  display: flex; align-items: center; gap: 10px;
  height: 56px; padding: 0 8px;
  background: var(--dl-bg);
  border-bottom: 1px solid var(--dl-line);
}
.dl-backbtn {
  display: flex; align-items: center; justify-content: center;
  width: 40px; height: 40px; border: 0; background: transparent;
  color: var(--dl-ink); border-radius: var(--dl-pill); cursor: pointer;
}
.dl-title { font-size: 17px; font-weight: 700; letter-spacing: -0.02em; }

.dl-chips {
  display: flex; gap: 8px; padding: 12px 16px;
  overflow-x: auto; scrollbar-width: none;
  position: sticky; top: 56px; z-index: 29;
  background: var(--dl-bg); border-bottom: 1px solid var(--dl-line);
}
.dl-chips::-webkit-scrollbar { display: none; }
.dl-chip {
  flex: none; height: 34px; padding: 0 14px;
  border-radius: var(--dl-pill); border: 1px solid var(--dl-line);
  background: transparent; color: var(--dl-ink-2);
  font-size: 13px; font-weight: 600; cursor: pointer; white-space: nowrap;
}
.dl-chip.active { background: var(--dl-ink); color: var(--dl-bg); border-color: var(--dl-ink); }

.dl-grid {
  display: grid; grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 12px; padding: 16px 0;
}
.dl-card {
  display: flex; flex-direction: column; text-align: left;
  background: var(--dl-surface); border: 1px solid var(--dl-line);
  border-radius: var(--dl-radius); overflow: hidden; padding: 0;
  cursor: pointer;
}
.dl-card:active { transform: scale(0.98); }
.dl-media { position: relative; aspect-ratio: 1; background: var(--dl-surface-2); }
.dl-media img { width: 100%; height: 100%; object-fit: cover; display: block; }
.dl-badge {
  position: absolute; top: 8px; left: 8px;
  height: 24px; padding: 0 8px; border-radius: var(--dl-pill);
  background: var(--dl-accent); color: var(--dl-accent-ink);
  font-size: 12px; font-weight: 800;
  display: inline-flex; align-items: center;
}
.dl-soon {
  position: absolute; top: 8px; right: 8px;
  height: 22px; padding: 0 8px; border-radius: var(--dl-pill);
  background: var(--dl-accent-soft); color: var(--dl-accent);
  font-size: 11px; font-weight: 700;
  display: inline-flex; align-items: center;
}
.dl-body { padding: 10px; display: flex; flex-direction: column; gap: 6px; flex: 1; }
.dl-name {
  font-size: 13px; font-weight: 600; line-height: 1.3; color: var(--dl-ink);
  display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden;
}
.dl-price { display: flex; align-items: baseline; gap: 6px; font-variant-numeric: tabular-nums; }
.dl-sale { font-size: 14px; font-weight: 700; color: var(--dl-ink); }
.dl-mrp { font-size: 12px; color: var(--dl-ink-3); text-decoration: line-through; }
.dl-brandline { display: flex; align-items: center; gap: 6px; font-size: 12px; color: var(--dl-ink-3); }
.dl-brandline img { width: 18px; height: 18px; border-radius: var(--dl-pill); object-fit: cover; }
.dl-cta {
  margin-top: auto; height: 36px; border: 0; border-radius: var(--dl-radius);
  background: var(--dl-accent-cta); color: var(--dl-accent-ink);
  font-size: 13px; font-weight: 700; cursor: pointer;
}
.dl-empty {
  margin: 24px 0; padding: 32px 20px; text-align: center;
  border: 1px solid var(--dl-line); border-radius: var(--dl-radius);
  background: var(--dl-surface);
  display: flex; flex-direction: column; align-items: center; gap: 8px;
}
.dl-empty-title { font-size: 15px; font-weight: 700; color: var(--dl-ink); }
.dl-empty-sub { font-size: 13px; color: var(--dl-ink-3); line-height: 1.5; max-width: 320px; }
.dl-error { margin: 24px 0; padding: 24px; border: 1px solid var(--dl-line); border-radius: var(--dl-radius); text-align: center; }
.dl-retry {
  margin-top: 12px; height: 36px; padding: 0 18px; border: 1px solid var(--color-line-strong);
  border-radius: var(--dl-radius); background: transparent; color: var(--dl-ink);
  font-size: 13px; font-weight: 600; cursor: pointer;
}
.dl-skeleton { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 12px; padding: 16px 0; }
.dl-sk-card { aspect-ratio: 0.78; border-radius: var(--dl-radius); background: var(--dl-surface); border: 1px solid var(--dl-line); }

@media (min-width: 768px) {
  .dl-grid, .dl-skeleton { grid-template-columns: repeat(3, minmax(0, 1fr)); }
}
@media (min-width: 1024px) {
  .dl-root { padding-bottom: 32px; }
  .dl-backbtn { display: none; }
  .dl-shell { max-width: 960px; }
  .dl-grid, .dl-skeleton { grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 14px; }
  .dl-chips { padding-left: max(16px, calc((100% - 960px) / 2)); padding-right: max(16px, calc((100% - 960px) / 2)); }
}
```

- [ ] **Step 4: Client component**

Create `src/features/deals/DealsClient.tsx`:

```tsx
"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { ChevronLeft, Tag, Truck, RefreshCw } from "lucide-react";
import { OptimizedImage } from "@/components/ui/OptimizedImage";
import { openStoreLink } from "@/lib/open-store";
import { trackDealTap } from "@/services/analytics";
import type { DealCategory } from "./loadDeals";

type DealCard = {
  id: string;
  title: string;
  url: string;
  imageUrl: string | null;
  mrp: number | null;
  salePrice: number | null;
  discountPercent: number | null;
  endsAt: string | null;
  brand: { id: string; name: string; image: string | null };
};

type Props = {
  initialItems: DealCard[];
  categories: DealCategory[];
};

function rupee(n: number): string {
  return `₹${Math.round(n).toLocaleString("en-IN")}`;
}

function secondsLeft(endsAt: string | null): number | null {
  if (!endsAt) return null;
  const t = Date.parse(endsAt) - Date.now();
  return Number.isNaN(t) || t <= 0 ? null : t;
}

export function DealsClient({ initialItems, categories }: Props) {
  const router = useRouter();
  const [items, setItems] = useState<DealCard[]>(initialItems);
  const [category, setCategory] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [failed, setFailed] = useState(false);
  const [, setTick] = useState(0);

  const goBack = () => {
    if (typeof window !== "undefined" && window.history.length > 1) {
      router.back();
    } else {
      router.push("/feed");
    }
  };

  useEffect(() => {
    const t = window.setInterval(() => setTick((n) => n + 1), 30_000);
    return () => window.clearInterval(t);
  }, []);

  const load = useCallback(async (cat: string | null) => {
    setLoading(true);
    setFailed(false);
    try {
      const qs = new URLSearchParams({ limit: "24" });
      if (cat) qs.set("category", cat);
      const res = await fetch(`/api/deals?${qs}`, { cache: "no-store" });
      if (!res.ok) throw new Error(String(res.status));
      const data = (await res.json()) as { items: DealCard[] };
      setItems(data.items);
      setCategory(cat);
    } catch {
      setFailed(true);
    } finally {
      setLoading(false);
    }
  }, []);

  const onDeal = (deal: DealCard) => {
    trackDealTap(deal.id, "deals_page");
    void fetch(`/api/deals/${deal.id}/tap`, { method: "POST" }).catch(() => undefined);
    openStoreLink(deal.url, deal.id);
  };

  return (
    <div className="dl-root" role="main">
      <h1 className="sr-only">Deals</h1>
      <div className="dl-topbar">
        <button type="button" className="dl-backbtn" aria-label="Back" onClick={goBack}>
          <ChevronLeft size={22} strokeWidth={2} />
        </button>
        <span className="dl-title">Deals</span>
      </div>

      {categories.length > 0 && (
        <div className="dl-chips" role="tablist" aria-label="Deal categories">
          <button
            type="button"
            role="tab"
            aria-selected={category === null}
            className={`dl-chip${category === null ? " active" : ""}`}
            onClick={() => void load(null)}
          >
            All
          </button>
          {categories.map((c) => (
            <button
              key={c.id}
              type="button"
              role="tab"
              aria-selected={category === c.id}
              className={`dl-chip${category === c.id ? " active" : ""}`}
              onClick={() => void load(c.id)}
            >
              {c.name}
            </button>
          ))}
        </div>
      )}

      <div className="dl-shell">
        {failed ? (
          <div className="dl-error">
            <p className="dl-empty-title">Couldn&apos;t load deals</p>
            <p className="dl-empty-sub">Something went wrong on our side.</p>
            <button type="button" className="dl-retry" onClick={() => void load(category)}>
              <RefreshCw size={14} style={{ marginRight: 6 }} aria-hidden />
              Try again
            </button>
          </div>
        ) : loading ? (
          <div className="dl-skeleton" role="status" aria-label="Loading deals">
            {Array.from({ length: 8 }, (_, i) => (
              <div key={i} className="dl-sk-card" />
            ))}
          </div>
        ) : items.length === 0 ? (
          <div className="dl-empty">
            <Tag size={28} strokeWidth={1.75} color="var(--color-ink3)" aria-hidden />
            <p className="dl-empty-title">No deals right now</p>
            <p className="dl-empty-sub">
              Brands drop offers here — check back soon, or browse Discover for products in videos.
            </p>
          </div>
        ) : (
          <div className="dl-grid">
            {items.map((deal) => {
              const left = secondsLeft(deal.endsAt);
              return (
                <div key={deal.id} className="dl-card">
                  <div className="dl-media">
                    {deal.imageUrl ? (
                      <OptimizedImage src={deal.imageUrl} alt="" width={300} height={300} />
                    ) : (
                      <span
                        style={{
                          display: "flex",
                          width: "100%",
                          height: "100%",
                          alignItems: "center",
                          justifyContent: "center",
                          color: "var(--color-ink3)",
                        }}
                      >
                        <Truck size={28} strokeWidth={1.75} aria-hidden />
                      </span>
                    )}
                    {deal.discountPercent ? (
                      <span className="dl-badge">{Math.round(deal.discountPercent)}% off</span>
                    ) : null}
                    {left !== null && left < 72 * 3600 * 1000 ? (
                      <span className="dl-soon">Ends soon</span>
                    ) : null}
                  </div>
                  <div className="dl-body">
                    <span className="dl-name">{deal.title}</span>
                    <span className="dl-price">
                      {deal.salePrice !== null && <span className="dl-sale">{rupee(deal.salePrice)}</span>}
                      {deal.mrp !== null && <span className="dl-mrp">{rupee(deal.mrp)}</span>}
                    </span>
                    <span className="dl-brandline">
                      {deal.brand.image ? <OptimizedImage src={deal.brand.image} alt="" width={18} height={18} /> : null}
                      {deal.brand.name}
                    </span>
                    <button type="button" className="dl-cta" onClick={() => onDeal(deal)}>
                      Open deal
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
```

- [ ] **Step 5: Route + loading skeleton**

Create `src/app/(main)/deals/page.tsx`:

```tsx
import type { Metadata } from "next";
import { loadDeals } from "@/features/deals/loadDeals";
import { DealsClient } from "@/features/deals/DealsClient";
import "@/features/deals/deals.css";

export const metadata: Metadata = {
  title: "Deals",
  description: "Live deals from brands on Getnayi — discounts, coupons and limited offers.",
  alternates: { canonical: "/deals" },
};

export default async function DealsPage() {
  let data;
  try {
    data = await loadDeals();
  } catch (error) {
    console.error("[deals] load failed:", error);
    data = { items: [], categories: [], hasDeals: false };
  }
  return <DealsClient initialItems={data.items as never} categories={data.categories} />;
}
```

Create `src/app/(main)/deals/loading.tsx`:

```tsx
export default function DealsLoading() {
  return (
    <div role="status" aria-label="Loading deals" style={{ minHeight: "100dvh", background: "#000000" }}>
      <div className="dl-root">
        <div className="dl-shell">
          <div className="dl-skeleton">
            {Array.from({ length: 8 }, (_, i) => (
              <div key={i} className="dl-sk-card" />
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
```

(Note: `#000000` here matches `discover/loading.tsx`'s existing literal — loading files are excluded from token verification only if `verify:tokens` already accepts that pattern; if `verify:tokens` flags it, replace with `background: var(--color-bg)`.)

- [ ] **Step 6: Discover entry — loader count**

In `src/features/discover/loadDiscover.ts`:
- Extend `DiscoverResult` with `hasDeals: boolean`.
- In `fetchDiscover`, add a fourth parallel promise:
```ts
supabase.from("Deal").select("id", { count: "exact", head: true }).eq("status", "ACTIVE"),
```
- After `Promise.all`, set `hasDeals: (dealsCount.count ?? 0) > 0`.
- Return it from both branches (guest `cachedJson` path included — key unchanged, stale 120s is fine).
- In `src/app/(main)/discover/page.tsx`: add `hasDeals: false` to the catch-fallback object (line ~20), and pass `hasDeals={data.hasDeals}` to `<DiscoverNext ... />`.

- [ ] **Step 7: Discover entry — UI button**

In `src/features/discover/DiscoverNext.tsx`:
- Destructure `hasDeals` from props (add `hasDeals` to the `any` props destructure at line 9).
- Immediately before the `categories` block (line 49), render:
```tsx
{hasDeals && (
  <div className="dc-cats" role="list">
    <button className="dc-cat" onClick={() => router.push("/deals")}>
      <span className="dc-cat-img" aria-hidden>
        <span className="dc-cat-fallback">%</span>
      </span>
      <span className="dc-cat-label">Deals</span>
    </button>
  </div>
)}
```
(This is a self-contained first-position entry; no existing chip changes → no layout risk. `dc-cat-fallback` styling already exists.)

- [ ] **Step 8: Typecheck + lint + verify**

Run: `npm run typecheck && npm run lint && npm run verify:css && npm run verify:illustrations && npm run verify:tokens`
Expected: all PASS. If `verify:css` fails on `deals.css`, fix braces/parens only.

- [ ] **Step 9: Manual smoke**

`http://localhost:3000/deals` → topbar, chips (if categories), empty state with Lucide `Tag` (no deals) or grid with cards; card CTA opens store URL and fires `deal_tap` (check `[Analytics]` dev log). `/discover` shows the Deals entry only when ACTIVE deals exist.

- [ ] **Step 10: Commit**

```bash
git add src/services/analytics.ts src/features/deals src/app/\(main\)/deals src/features/discover
git commit -m "feat(deals): /deals route, discover entry and deal_tap funnel event"
```

---

### Task 7: Admin API — list/create/detail/bulk

**Files:**
- Modify: `apps/admin/src/lib/validate.ts` (add `DEAL_STATUSES`, `DEAL_TRANSITIONS`)
- Modify: `apps/admin/src/lib/notify.ts` (add `dealStatusAlert`)
- Create: `apps/admin/src/app/api/deals/route.ts`
- Create: `apps/admin/src/app/api/deals/[id]/route.ts`
- Create: `apps/admin/src/app/api/deals/bulk/route.ts`
- Test: `apps/admin/src/lib/validate.test.ts` (create if absent — verify first with `glob apps/admin/src/lib/*.test.ts`; if a validate test exists, extend it)

**Interfaces:**
- Consumes: `requireAdminOrResponse` (`apps/admin/src/lib/session.ts`), `createAdminClient` (`apps/admin/src/lib/supabase/admin.ts`), `logAdminAction` (`apps/admin/src/lib/audit.ts`), `notifyUser` + `AdminAlertType` (`notify.ts` — new alerts reuse `"MODERATION"`), `isInSet`/`normalizeText` (`validate.ts`), `isDealStatus`/`dealStatusTransitionOk` — re-implemented locally in admin (admin app cannot import main-app `src/lib`; keep the transition map identical to Task 2's `DEAL_TRANSITIONS`).
- Produces (consumed by Task 8 UI):
  - `GET /api/deals?status=&q=` → `{ deals: AdminDealRow[], total: number }` — `AdminDealRow = { id, title, brand, brandId, discount, status, endsAt, createdAt, tapCount }`
  - `POST /api/deals` → `{ ok: true }` (admin create; `status` honored from body if in `DEAL_STATUSES`)
  - `GET/PATCH/DELETE /api/deals/[id]` → `{ ok: true }` / 400 invalid transition / 404
  - `PATCH /api/deals/bulk` body `{ ids: string[], status: string }` → `{ ok: true, updated: number }`

- [ ] **Step 1: Extend validate.ts**

Append to `apps/admin/src/lib/validate.ts`:

```ts
export const DEAL_STATUSES = new Set(["DRAFT", "PENDING_REVIEW", "ACTIVE", "EXPIRED", "ARCHIVED"]);

export const DEAL_TRANSITIONS: Record<string, readonly string[]> = {
  DRAFT: ["PENDING_REVIEW", "ARCHIVED"],
  PENDING_REVIEW: ["ACTIVE", "DRAFT", "ARCHIVED"],
  ACTIVE: ["EXPIRED", "ARCHIVED"],
  EXPIRED: ["ACTIVE", "ARCHIVED"],
  ARCHIVED: [],
};

export function dealTransitionOk(from: string, to: string): boolean {
  return (DEAL_TRANSITIONS[from] ?? []).includes(to);
}
```

- [ ] **Step 2: Write validation tests**

Create `apps/admin/src/lib/validate.test.ts`:

```ts
import { describe, it, expect } from "vitest";
import { DEAL_STATUSES, dealTransitionOk, isInSet, USER_ROLES } from "./validate";

describe("deal statuses", () => {
  it("accepts the five statuses case-insensitively via isInSet", () => {
    expect(isInSet("pending_review", DEAL_STATUSES)).toBe(true);
    expect(isInSet("ACTIVE", DEAL_STATUSES)).toBe(true);
    expect(isInSet("LIVE", DEAL_STATUSES)).toBe(false);
  });

  it("enforces the spec state machine", () => {
    expect(dealTransitionOk("DRAFT", "ACTIVE")).toBe(false);
    expect(dealTransitionOk("PENDING_REVIEW", "ACTIVE")).toBe(true);
    expect(dealTransitionOk("ACTIVE", "EXPIRED")).toBe(true);
    expect(dealTransitionOk("EXPIRED", "ACTIVE")).toBe(true);
    expect(dealTransitionOk("ARCHIVED", "ACTIVE")).toBe(false);
    expect(dealTransitionOk("UNKNOWN", "ACTIVE")).toBe(false);
  });

  it("keeps role vocabulary intact", () => {
    expect(isInSet("brand", USER_ROLES)).toBe(true);
  });
});
```

Run: `cd apps/admin && npx vitest run src/lib/validate.test.ts`
Expected: FAIL (module exists but `DEAL_STATUSES`/`dealTransitionOk` not yet exported if Step 1 not done — do Step 1 first if you ordered TDD strictly; both steps land together).

- [ ] **Step 3: Add `dealStatusAlert` to notify.ts**

Append to `apps/admin/src/lib/notify.ts`:

```ts
export function dealStatusAlert(
  status: string,
  dealTitle: string | null
): { title: string; body: string } | null {
  const t = (dealTitle || "Untitled deal").slice(0, 140);
  switch (status) {
    case "ACTIVE":
      return {
        title: "Your deal is live",
        body: `"${t}" passed review and is now visible on Getnayi.`,
      };
    case "ARCHIVED":
      return {
        title: "Deal archived",
        body: `"${t}" was archived and is no longer shown to shoppers.`,
      };
    case "DRAFT":
      return {
        title: "Deal saved as draft",
        body: `"${t}" is back in draft — edit and resubmit when ready.`,
      };
    default:
      return null;
  }
}
```

- [ ] **Step 4: Admin list + create route**

Create `apps/admin/src/app/api/deals/route.ts`:

```ts
import { NextRequest, NextResponse } from "next/server";
import { logAdminAction } from "@/lib/audit";
import { createAdminClient } from "@/lib/supabase/admin";
import { requireAdminOrResponse } from "@/lib/session";
import { DEAL_STATUSES, isInSet, normalizeText } from "@/lib/validate";

export async function GET(request: NextRequest) {
  try {
    const auth = await requireAdminOrResponse(request);
    if ("error" in auth) return auth.error;
    const admin = createAdminClient();
    await admin.rpc("expire_deals");

    const { searchParams } = new URL(request.url);
    const status = searchParams.get("status");
    const q = searchParams.get("q");

    let query = admin
      .from("Deal")
      .select(`
        id, title, status, "discountPercent", "endsAt", "createdAt", "tapCount",
        "brandId", brand:User!Deal_brandId_fkey(name, username)
      `)
      .order("createdAt", { ascending: false })
      .limit(100);
    if (status && status !== "all") query = query.eq("status", status.toUpperCase());

    const { data, error } = await query;
    if (error) throw error;

    const rows = (data ?? []).map((d: any) => {
      const brand = Array.isArray(d.brand) ? d.brand[0] : d.brand;
      return {
        id: d.id,
        title: d.title,
        brand: brand?.name || brand?.username || "—",
        brandId: d.brandId,
        discount: d.discountPercent ?? null,
        status: d.status,
        endsAt: d.endsAt,
        createdAt: d.createdAt,
        tapCount: d.tapCount ?? 0,
      };
    });

    const needle = q ? normalizeText(q).toLowerCase() : null;
    const filtered = needle
      ? rows.filter((r: any) => r.title.toLowerCase().includes(needle) || r.brand.toLowerCase().includes(needle))
      : rows;

    return NextResponse.json({ deals: filtered, total: filtered.length });
  } catch (error) {
    console.error("Admin deals API error:", error);
    return NextResponse.json({ error: "Failed to fetch deals" }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  try {
    const auth = await requireAdminOrResponse(request);
    if ("error" in auth) return auth.error;
    const admin = createAdminClient();
    const body = await request.json().catch(() => ({}));
    const title = typeof body.title === "string" ? normalizeText(body.title) : "";
    const brandId = typeof body.brandId === "string" ? body.brandId : "";
    const url = typeof body.url === "string" ? body.url : "";

    if (title.length < 3 || title.length > 80) {
      return NextResponse.json({ error: "Title must be 3-80 characters" }, { status: 400 });
    }
    if (!brandId) return NextResponse.json({ error: "brandId is required" }, { status: 400 });
    if (!/^https:\/\//.test(url)) {
      return NextResponse.json({ error: "Deal url must be https" }, { status: 400 });
    }

    const status = typeof body.status === "string" && isInSet(body.status, DEAL_STATUSES)
      ? body.status.toUpperCase()
      : "ACTIVE";

    const { data, error } = await admin
      .from("Deal")
      .insert({
        title,
        url,
        description: typeof body.description === "string" ? body.description.slice(0, 500) : null,
        imageUrl: typeof body.imageUrl === "string" && /^https:\/\//.test(body.imageUrl) ? body.imageUrl : null,
        mrp: Number.isFinite(Number(body.mrp)) && body.mrp !== null && body.mrp !== "" ? Number(body.mrp) : null,
        salePrice: Number.isFinite(Number(body.salePrice)) && body.salePrice !== null && body.salePrice !== "" ? Number(body.salePrice) : null,
        couponCode: typeof body.couponCode === "string" ? body.couponCode.slice(0, 32) : null,
        "categoryId": typeof body.categoryId === "string" ? body.categoryId : null,
        "endsAt": typeof body.endsAt === "string" ? body.endsAt : null,
        status,
        "brandId": brandId,
        "createdBy": "admin",
      })
      .select("id")
      .single();

    if (error) throw error;

    await logAdminAction({
      action: "deal.create",
      resourceType: "Deal",
      resourceId: data.id,
      after: { title, status, brandId },
      request,
    });

    return NextResponse.json({ ok: true, id: data.id });
  } catch (error) {
    console.error("Admin deal create error:", error);
    return NextResponse.json({ error: "Failed to create deal" }, { status: 500 });
  }
}
```

- [ ] **Step 5: Admin detail route**

Create `apps/admin/src/app/api/deals/[id]/route.ts`:

```ts
import { NextRequest, NextResponse } from "next/server";
import { logAdminAction } from "@/lib/audit";
import { createAdminClient } from "@/lib/supabase/admin";
import { requireAdminOrResponse } from "@/lib/session";
import { dealTransitionOk, isInSet, DEAL_STATUSES, normalizeText } from "@/lib/validate";
import { dealStatusAlert, notifyUser } from "@/lib/notify";

type Ctx = { params: Promise<{ id: string }> };

export async function GET(request: NextRequest, { params }: Ctx) {
  try {
    const auth = await requireAdminOrResponse(request);
    if ("error" in auth) return auth.error;
    const admin = createAdminClient();
    const { id } = await params;
    const { data, error } = await admin
      .from("Deal")
      .select(`
        *, brand:User!Deal_brandId_fkey(id, name, username),
        products:ProductLink(id, title, url, "dealId")
      `)
      .eq("id", id)
      .maybeSingle();
    if (error) throw error;
    if (!data) return NextResponse.json({ error: "Deal not found" }, { status: 404 });
    return NextResponse.json({ deal: data });
  } catch (error) {
    console.error("Admin deal detail error:", error);
    return NextResponse.json({ error: "Failed to fetch deal" }, { status: 500 });
  }
}

export async function PATCH(request: NextRequest, { params }: Ctx) {
  try {
    const auth = await requireAdminOrResponse(request);
    if ("error" in auth) return auth.error;
    const admin = createAdminClient();
    const { id } = await params;
    const body = await request.json().catch(() => ({}));

    const { data: before } = await admin.from("Deal").select("id, status, title, url").eq("id", id).maybeSingle();
    if (!before) return NextResponse.json({ error: "Deal not found" }, { status: 404 });

    const patch: Record<string, unknown> = { updatedAt: new Date().toISOString() };
    if (typeof body.title === "string") patch.title = normalizeText(body.title).slice(0, 80);
    if (typeof body.description === "string") patch.description = body.description.slice(0, 500);
    if (typeof body.url === "string" && /^https:\/\//.test(body.url)) patch.url = body.url;
    if (typeof body.endsAt === "string" || body.endsAt === null) patch.endsAt = body.endsAt;
    if (typeof body.categoryId === "string" || body.categoryId === null) patch.categoryId = body.categoryId;
    if (typeof body.couponCode === "string" || body.couponCode === null) patch.couponCode = body.couponCode;

    const nextStatus = typeof body.status === "string" && isInSet(body.status, DEAL_STATUSES)
      ? body.status.toUpperCase()
      : null;

    if (nextStatus && nextStatus !== before.status) {
      if (!dealTransitionOk(before.status, nextStatus)) {
        return NextResponse.json({ error: "Invalid status transition" }, { status: 400 });
      }
      if (nextStatus === "ACTIVE" && typeof patch.endsAt === "string" && patch.endsAt !== null) {
        if (Date.parse(patch.endsAt) <= Date.now()) {
          return NextResponse.json({ error: "Re-extend endsAt before reactivating" }, { status: 400 });
        }
      }
      patch.status = nextStatus;
    }

    const { data: updated, error } = await admin
      .from("Deal")
      .update(patch)
      .eq("id", id)
      .select("id, status, title, \"brandId\"")
      .single();
    if (error) throw error;

    await logAdminAction({
      action: nextStatus && nextStatus !== before.status ? "deal.status.update" : "deal.update",
      resourceType: "Deal",
      resourceId: id,
      before,
      after: patch,
      request,
    });

    if (patch.status) {
      const alert = dealStatusAlert(patch.status as string, updated.title);
      if (alert) {
        await notifyUser({
          userId: updated.brandId,
          type: "MODERATION",
          title: alert.title,
          body: alert.body,
          data: { kind: "deal", dealId: id, status: patch.status },
        });
      }
    }

    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error("Admin deal update error:", error);
    return NextResponse.json({ error: "Failed to update deal" }, { status: 500 });
  }
}

export async function DELETE(request: NextRequest, { params }: Ctx) {
  try {
    const auth = await requireAdminOrResponse(request);
    if ("error" in auth) return auth.error;
    const admin = createAdminClient();
    const { id } = await params;

    const { data: before } = await admin.from("Deal").select("id, status, title").eq("id", id).maybeSingle();
    if (!before) return NextResponse.json({ error: "Deal not found" }, { status: 404 });
    if (before.status !== "DRAFT") {
      return NextResponse.json({ error: "Only draft deals can be deleted — archive instead" }, { status: 400 });
    }

    const { error } = await admin.from("Deal").delete().eq("id", id);
    if (error) throw error;

    await logAdminAction({
      action: "deal.delete",
      resourceType: "Deal",
      resourceId: id,
      before,
      request,
    });

    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error("Admin deal delete error:", error);
    return NextResponse.json({ error: "Failed to delete deal" }, { status: 500 });
  }
}
```

- [ ] **Step 6: Admin bulk route**

Create `apps/admin/src/app/api/deals/bulk/route.ts`:

```ts
import { NextRequest, NextResponse } from "next/server";
import { logAdminAction } from "@/lib/audit";
import { createAdminClient } from "@/lib/supabase/admin";
import { requireAdminOrResponse } from "@/lib/session";
import { dealTransitionOk, isInSet, DEAL_STATUSES } from "@/lib/validate";
import { dealStatusAlert, notifyUsers, type AlertInput } from "@/lib/notify";

export async function PATCH(request: NextRequest) {
  try {
    const auth = await requireAdminOrResponse(request);
    if ("error" in auth) return auth.error;
    const admin = createAdminClient();
    const body = await request.json().catch(() => ({}));
    const { ids, status } = body;

    if (!Array.isArray(ids) || ids.length === 0) {
      return NextResponse.json({ error: "ids array is required" }, { status: 400 });
    }
    if (!status || !isInSet(status, DEAL_STATUSES)) {
      return NextResponse.json({ error: "Valid status is required" }, { status: 400 });
    }
    const nextStatus = status.toUpperCase();
    const cleanIds = ids
      .filter((v: unknown): v is string => typeof v === "string")
      .map((v: string) => v.trim())
      .filter(Boolean);
    if (cleanIds.length === 0) {
      return NextResponse.json({ error: "No valid ids provided" }, { status: 400 });
    }

    const { data: existing } = await admin
      .from("Deal")
      .select("id, status, title, \"brandId\"")
      .in("id", cleanIds);

    const rows = (existing ?? []) as Array<{ id: string; status: string; title: string; brandId: string }>;
    const movable = rows.filter((r) => r.status !== nextStatus && dealTransitionOk(r.status, nextStatus));

    if (movable.length === 0) {
      return NextResponse.json({ error: "No deals accept that transition" }, { status: 400 });
    }

    const { error } = await admin
      .from("Deal")
      .update({ status: nextStatus, updatedAt: new Date().toISOString() })
      .in("id", movable.map((r) => r.id));
    if (error) throw error;

    const alerts: AlertInput[] = [];
    for (const row of movable) {
      const alert = dealStatusAlert(nextStatus, row.title);
      if (alert) {
        alerts.push({
          userId: row.brandId,
          type: "MODERATION",
          title: alert.title,
          body: alert.body,
          data: { kind: "deal", dealId: row.id, status: nextStatus },
        });
      }
    }
    if (alerts.length > 0) await notifyUsers(alerts);

    await logAdminAction({
      action: "deal.bulk.status",
      resourceType: "Deal",
      resourceId: movable.map((r) => r.id).join(","),
      before: rows.map((r) => ({ id: r.id, status: r.status })),
      after: { status: nextStatus },
      request,
    });

    return NextResponse.json({ ok: true, updated: movable.length });
  } catch (error) {
    console.error("Admin deals bulk error:", error);
    return NextResponse.json({ error: "Failed to update deals" }, { status: 500 });
  }
}
```

- [ ] **Step 7: Typecheck + tests + lint (admin)**

Run: `cd apps/admin && npm run typecheck && npx vitest run src/lib/validate.test.ts && npm run lint`
Expected: all PASS. (If admin has no vitest config, run from repo root: `npx vitest run apps/admin/src/lib/validate.test.ts`.)

- [ ] **Step 8: Commit**

```bash
git add apps/admin/src/lib/validate.ts apps/admin/src/lib/notify.ts apps/admin/src/app/api/deals apps/admin/src/lib/validate.test.ts
git commit -m "feat(admin): deals API with state machine, audit logging and brand alerts"
```

---

### Task 8: Admin UI — sidebar, StatusBadge, deals page

**Files:**
- Modify: `apps/admin/src/components/admin/AdminSidebar.tsx` (Content group, after `Videos` — line ~56; add `Tag` to the lucide import at line 6-42)
- Modify: `apps/admin/src/components/admin/StatusBadge.tsx` (add tones)
- Create: `apps/admin/src/app/(panel)/deals/page.tsx`

**Interfaces:**
- Consumes: `DataTable` + `Column` (`apps/admin/src/components/admin/DataTable.tsx` — supports `selectable`, `selectedRows`, `onSelectionChange`), `PageHeader`, `StatusBadge`, `Sheet`, `Button`, admin APIs from Task 7.
- Produces: `/deals` panel page; sidebar link `/deals`.

- [ ] **Step 1: Sidebar entry**

In `apps/admin/src/components/admin/AdminSidebar.tsx`:
- Add `Tag,` to the lucide-react import list (alphabetical placement near `Target`/`Store` is fine).
- In the Content group `items` array, after `{ href: "/videos", ... }` (line 56), add:
```ts
{ href: "/deals", label: "Deals", icon: Tag },
```

- [ ] **Step 2: StatusBadge tones**

In `apps/admin/src/components/admin/StatusBadge.tsx` `tones` record, add:
```ts
draft: "bg-white/8 text-ink-3",
expired: "bg-white/8 text-ink-3",
archived: "bg-white/8 text-ink-3",
```
(`active` already maps to emerald, `pending` maps to amber — `pending_review` lowercases to `pendingreview` which misses the `pending` key, so ALSO add: `pendingreview: "bg-amber-400/10 text-amber-400",`.)

- [ ] **Step 3: Deals panel page**

Create `apps/admin/src/app/(panel)/deals/page.tsx` — follow the exact load/filter/bulk/Sheet structure of `apps/admin/src/app/(panel)/videos/page.tsx` (read it first — do not import from it), with this contract:

```tsx
"use client";

import { useCallback, useEffect, useState } from "react";
import { PageHeader } from "@/components/admin/PageHeader";
import { DataTable, type Column } from "@/components/admin/DataTable";
import { StatusBadge } from "@/components/admin/StatusBadge";
import { Button } from "@/components/ui/Button";
import { Sheet } from "@/components/ui/Sheet";
import { Search, Tag } from "lucide-react";

const filters = ["all", "pending_review", "active", "draft", "expired", "archived"] as const;

type DealRow = {
  id: string;
  title: string;
  brand: string;
  brandId: string;
  discount: number | null;
  status: string;
  endsAt: string | null;
  createdAt: string;
  tapCount: number;
};
```

Required behaviors (mirror videos page's `load`, `bulk`, `Sheet` handlers):
- `load()`: `fetch(\`/api/deals?status=${filter}&q=${encodeURIComponent(query)}\`)` → `{ deals, total }`; `setLoading` around it; `useCallback` deps `[filter, query]`; debounce query via the same pattern videos uses.
- Columns: selection checkbox (when `selectable`), title, brand, discount (`{discount}% off` or `—`), `StatusBadge status={row.status}`, endsAt (locale date or `—`), taps.
- Filter chips from `filters`; search input with `Search` icon.
- Row click → `Sheet` with the deal fields + status transition buttons filtered through an inline map identical to Task 7's `DEAL_TRANSITIONS` (e.g. for `active`: buttons `Archive`, `Expire`); each button `PATCH /api/deals/[id]` with `{ status }`; on 400 show the returned error text.
- Bulk bar: `selectable` DataTable, `selectedRows: Set<string>`; buttons `Approve` (`ACTIVE`), `Archive` (`ARCHIVED`), `Submit for review` (`PENDING_REVIEW`) → `PATCH /api/deals/bulk`; disable buttons whose transition isn't legal for the majority-selected statuses (compute with the same map; if mixed and illegal → disabled).
- Create button (header action) → `Sheet` with form fields (title, url, brandId, mrp, salePrice, description, endsAt) → `POST /api/deals`.
- Empty: `<Tag />` + "No deals yet"; loading: the same skeleton videos uses; error: inline alert + retry (Lucide icons only).
- After any mutation: re-`load()`, clear selection.

Write the component fully in-file following videos' JSX conventions (className strings from the admin Tailwind palette — `text-ink`, `border-line`, `bg-surface`, etc.).

- [ ] **Step 4: Typecheck + lint (admin)**

Run: `cd apps/admin && npm run typecheck && npm run lint`
Expected: PASS.

- [ ] **Step 5: Manual smoke**

`cd apps/admin && npm run dev` → `http://localhost:3001/deals` (gate cookie first): sidebar shows Deals under Content; empty table; create a deal via sheet with an Amazon URL + a BRAND id → appears `ACTIVE`; row → Archive via sheet → StatusBadge updates; bulk approve on 2 drafts works; illegal transition (Draft → Archive on an Active row is legal; Active → Draft is not) returns the 400 error inline.

- [ ] **Step 6: Commit**

```bash
git add apps/admin/src/components/admin/AdminSidebar.tsx apps/admin/src/components/admin/StatusBadge.tsx "apps/admin/src/app/(panel)/deals/page.tsx"
git commit -m "feat(admin): Deals panel page with filters, bulk actions and status sheet"
```

---

### Task 9: E2E — deals

**Files:**
- Modify: `tests/e2e/helpers.ts` (add `setUserRole` — note the companion plan also adds `promoteToCreator`; implement BOTH names as one function `setUserRole(userId, role)` plus a thin `promoteToCreator` alias if that plan runs after)
- Create: `tests/e2e/deals.spec.ts`

**Interfaces:**
- Consumes: `loadEnv`, service-role client pattern from `helpers.ts` (`markOnboarded`), `playwright.config.ts` (baseURL `http://localhost:3000`, webServer `npm run dev`).
- Produces: e2e coverage for routes + gates.

- [ ] **Step 1: Add role helper to `tests/e2e/helpers.ts`**

```ts
export async function setUserRole(userId: string, role: "USER" | "CREATOR" | "BRAND" | "ADMIN"): Promise<void> {
  loadEnv({ path: join(process.cwd(), ".env.local") });
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !serviceKey) return;
  try {
    const admin = createServiceClient(url, serviceKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
    await admin.from("User").update({ role }).eq("id", userId);
  } catch {}
}
```
(Export the already-internally-used `lastCreatedUserId` or return the id from `loginAsFreshUser` — check its current signature; it stores `lastCreatedUserId` module-level. Add `export function lastE2eUserId(): string | null { return lastCreatedUserId; }`.)

- [ ] **Step 2: Write the spec**

Create `tests/e2e/deals.spec.ts`:

```ts
import { expect, test } from "@playwright/test";
import { loginAsFreshUser, cleanupE2eUser, lastE2eUserId, setUserRole } from "./helpers";

test.describe("Deals", () => {
  test.describe.configure({ timeout: 60_000 });

  test.afterEach(async () => {
    await cleanupE2eUser();
  });

  test("guest sees /deals with empty or grid state", async ({ page }) => {
    await page.goto("/deals", { waitUntil: "domcontentloaded" });
    await expect(page.locator("h1.sr-only")).toHaveText("Deals");
    const empty = page.locator(".dl-empty");
    const grid = page.locator(".dl-grid");
    await expect(empty.or(grid).first()).toBeVisible({ timeout: 15_000 });
  });

  test("guest POST to brand endpoint is rejected", async ({ request }) => {
    const res = await request.post("/api/deals/new", {
      data: { title: "Should not work", url: "https://www.amazon.in/dp/B0X" },
    });
    expect(res.status()).toBe(401);
  });

  test("authenticated non-brand gets 403 on brand endpoint", async ({ context, page, request }) => {
    await loginAsFreshUser(context);
    const cookies = await context.cookies();
    const authCookie = cookies.find((c) => c.name.includes("auth-token"));
    const res = await request.post("/api/deals/new", {
      data: { title: "Regular user deal", url: "https://www.amazon.in/dp/B0X" },
      headers: authCookie ? { cookie: `${authCookie.name}=${authCookie.value}` } : undefined,
    });
    expect(res.status()).toBe(403);
    expect(page).toBeTruthy();
  });

  test("tap on unknown deal returns 404 and rate-limits after repeated calls", async ({ request }) => {
    const first = await request.post("/api/deals/nope-nope/tap");
    expect(first.status()).toBe(404);
    const statuses: number[] = [];
    for (let i = 0; i < 25; i++) {
      const r = await request.post("/api/deals/nope-nope/tap");
      statuses.push(r.status());
    }
    expect(statuses).toContain(429);
  });

  test("BRAND user can post a deal that lands in PENDING_REVIEW", async ({ context, request }) => {
    await loginAsFreshUser(context);
    const userId = lastE2eUserId();
    expect(userId).toBeTruthy();
    await setUserRole(userId!, "BRAND");

    const cookies = await context.cookies();
    const authCookie = cookies.find((c) => c.name.includes("auth-token"));
    const res = await request.post("/api/deals/new", {
      data: {
        title: "E2E deal title",
        url: "https://www.amazon.in/dp/B0E2ETEST",
        status: "ACTIVE",
        mrp: 999,
        salePrice: 499,
      },
      headers: authCookie ? { cookie: `${authCookie.name}=${authCookie.value}` } : undefined,
    });
    expect(res.status()).toBe(201);
    const body = await res.json();
    expect(body.deal.status).toBe("PENDING_REVIEW");
  });
});
```

- [ ] **Step 3: Run the spec**

Run: `npx playwright test tests/e2e/deals.spec.ts`
Expected: PASS (5 tests). If dev server isn't running, Playwright starts it via `webServer` (120s timeout). On OneDrive `MODULE_NOT_FOUND` during boot, apply the temp-dev-copy workaround from Global Constraints.

- [ ] **Step 4: Commit**

```bash
git add tests/e2e/helpers.ts tests/e2e/deals.spec.ts
git commit -m "test(deals): e2e for route rendering, gates and tap rate limit"
```

---

### Task 10: Completion gate

**Files:** none (verification only); plus `docs/superpowers/specs/2026-10-02-deals-discovery-design.md` §11 stays authoritative.

- [ ] **Step 1: Unit + static gates (repo root)**

Run:
```powershell
npm run typecheck
npm run lint
npm run test
npm run verify:css
npm run verify:illustrations
npm run verify:tokens
```
Expected: all PASS. Fix failures in code — never in baselines or gate scripts.

- [ ] **Step 2: Visual gate**

Run: `npm run test:visual`
Expected: **PASS with zero updated snapshots.** A changed PNG is a regression (this plan must not alter any snapshotted route — `/discover` is intentionally not snapshotted). Investigate rather than update.

- [ ] **Step 3: Admin gates**

Run: `cd apps/admin && npm run typecheck && npm run lint`
Expected: PASS.

- [ ] **Step 4: Production build (temp copy — OneDrive EINVAL workaround)**

```powershell
robocopy "C:\Users\venug\OneDrive\Desktop\SHRISTY" "C:\Users\venug\AppData\Local\Temp\opencode\buildcheck" /MIR /XD .next node_modules .git visual playwright-report test-results /NFL /NDL /NJH /NJS
cmd /c mklink /J "C:\Users\venug\AppData\Local\Temp\opencode\buildcheck\node_modules" "C:\Users\venug\OneDrive\Desktop\SHRISTY\node_modules"
cd C:\Users\venug\AppData\Local\Temp\opencode\buildcheck
npm run build
```
Expected: build succeeds.

- [ ] **Step 5: E2E full suite (regression check)**

Run: `npx playwright test tests/e2e/`
Expected: PASS (guards/auth/feed unchanged; new deals spec green).

- [ ] **Step 6: Final commit (if any gate fixes landed)**

```bash
git add -A
git commit -m "fix(deals): completion gate fixes"
```
Skip if the tree is already clean.
