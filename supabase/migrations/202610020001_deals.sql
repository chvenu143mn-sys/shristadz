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
--   -- restore the previous constraint list from 2026-09-28-0008_coupon_copy_analytics.sql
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
security definer
set search_path to 'public', 'pg_temp'
as $$
  select d.id, d."brandId", d.title, d.description, d.url, d."imageUrl",
         d."mrp", d."salePrice", d."discountPercent", d."couponCode",
         d."endsAt", d."viewCount", d."tapCount", d."createdAt",
         u.name, u.username, u.image, coalesce(bp."isBrandVerified", false) as brand_verified
  from public."Deal" d
  left join public."BrandProfile" bp on bp."userId" = d."brandId"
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
revoke execute on function public.expire_deals() from public, anon, authenticated;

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
         "tapCount"  = "tapCount"  + case when p_kind = 'tap' then 1 else 0 end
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
    'referral_visit','progress','profile_visit','product_impression','coupon_copy','deal_tap'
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
