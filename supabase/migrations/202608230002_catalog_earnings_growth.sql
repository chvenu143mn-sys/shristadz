-- Product catalog normalization + beauty attributes + creator earnings +
-- referral + brand pilots + saved-product alerts (war-room Parts 8, 9, 13, 18,
-- 19, 23, 24).
--
-- Apply via Supabase SQL editor / supabase MCP. NOT safe for `prisma db push`
-- drop prompts: new tables are unmodeled; column additions on Prisma-modeled
-- tables (Video, ProductLink, User) must also be mirrored in prisma/schema.prisma.

-- 1. Beauty attributes on Video (doubt-based filters, Part 9/24).
alter table public."Video"
  add column if not exists "skinTypes" text[] not null default '{}',
  add column if not exists "concerns" text[] not null default '{}',
  add column if not exists "priceBand" text
    check ("priceBand" is null or "priceBand" = any (array['UNDER_300','UNDER_500','UNDER_1000','UNDER_2000','ABOVE_2000']));

create index if not exists idx_video_skin_types on public."Video" using gin ("skinTypes");
create index if not exists idx_video_concerns on public."Video" using gin ("concerns");
create index if not exists idx_video_price_band on public."Video" ("priceBand");

-- 2. Product catalog: normalized products keyed by URL hash (intent graph, Part 23).
create table if not exists public."Product" (
  id text primary key,
  "urlHash" text not null unique,
  "canonicalUrl" text not null,
  title text not null,
  "imageUrl" text,
  "priceMin" numeric,
  "priceMax" numeric,
  "storeName" text,
  "categoryId" text references public."Category"(id),
  "videoCount" integer not null default 0,
  "clickCount" integer not null default 0,
  "createdAt" timestamptz not null default now(),
  "updatedAt" timestamptz not null default now()
);
create index if not exists idx_product_category on public."Product" ("categoryId");
create index if not exists idx_product_title_trgm on public."Product" using gin (title gin_trgm_ops);

alter table public."Product" enable row level security;
drop policy if exists products_select_published on public."Product";
create policy products_select_published on public."Product"
  for select using (true);
drop policy if exists products_admin_all on public."Product";
create policy products_admin_all on public."Product"
  for all using (is_admin()) with check (is_admin());

-- 3. Link ProductLink rows to the normalized catalog.
alter table public."ProductLink"
  add column if not exists "productId" text references public."Product"(id),
  add column if not exists "isDupeOf" text references public."ProductLink"(id);
create index if not exists idx_product_link_product on public."ProductLink" ("productId");

-- 4. Creator earnings ledger (Part 19: "your reviews finally pay").
create table if not exists public.creator_earnings (
  id bigint generated always as identity primary key,
  creator_id text not null,
  video_id text,
  product_link_id text,
  event_type text not null check (event_type = any (array['store_click','product_open','bonus','payout'])),
  amount_paise integer not null default 0,
  status text not null default 'PENDING' check (status = any (array['PENDING','CONFIRMED','PAID','REVERSED'])),
  meta jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);
create index if not exists idx_creator_earnings_creator on public.creator_earnings (creator_id, created_at desc);
create index if not exists idx_creator_earnings_video on public.creator_earnings (video_id);

alter table public.creator_earnings enable row level security;
drop policy if exists creator_earnings_deny_public on public.creator_earnings;
create policy creator_earnings_deny_public on public.creator_earnings
  for all using (false) with check (false);

-- 5. Referral program (Part 13/24: share-to-get-perks, creator referral bonuses).
alter table public."User"
  add column if not exists "referralCode" text unique,
  add column if not exists "referredBy" text,
  add column if not exists "referralCount" integer not null default 0;

create table if not exists public.referral_events (
  id bigint generated always as identity primary key,
  referrer_id text not null,
  referred_id text,
  ref_code text not null,
  event_type text not null check (event_type = any (array['visit','signup','activated'])),
  created_at timestamptz not null default now()
);
create index if not exists idx_referral_events_referrer on public.referral_events (referrer_id, created_at desc);
create index if not exists idx_referral_events_code on public.referral_events (ref_code);

alter table public.referral_events enable row level security;
drop policy if exists referral_events_deny_public on public.referral_events;
create policy referral_events_deny_public on public.referral_events
  for all using (false) with check (false);

-- 6. Brand pilots (Part 13/18/25: free pilots -> dashboards -> case studies).
create table if not exists public.brand_pilots (
  id text primary key,
  brand_user_id text not null,
  brand_name text not null,
  status text not null default 'APPLIED' check (status = any (array['APPLIED','APPROVED','ACTIVE','COMPLETED','REJECTED'])),
  notes text,
  "createdAt" timestamptz not null default now(),
  "updatedAt" timestamptz not null default now()
);

create table if not exists public.brand_pilot_products (
  id text primary key,
  pilot_id text not null references public.brand_pilots(id) on delete cascade,
  product_name text not null,
  product_url text,
  notes text,
  "createdAt" timestamptz not null default now()
);

alter table public.brand_pilots enable row level security;
drop policy if exists brand_pilots_deny_public on public.brand_pilots;
create policy brand_pilots_deny_public on public.brand_pilots
  for all using (false) with check (false);
alter table public.brand_pilot_products enable row level security;
drop policy if exists brand_pilot_products_deny_public on public.brand_pilot_products;
create policy brand_pilot_products_deny_public on public.brand_pilot_products
  for all using (false) with check (false);

-- 7. Saved-product alerts (Part 24 retention: price/doubt alerts on saved items).
create table if not exists public.saved_product_alerts (
  id bigint generated always as identity primary key,
  user_id text not null,
  product_link_id text not null,
  alert_type text not null check (alert_type = any (array['price_drop','new_video','doubt_answered'])),
  active boolean not null default true,
  created_at timestamptz not null default now(),
  unique (user_id, product_link_id, alert_type)
);
create index if not exists idx_saved_alerts_user on public.saved_product_alerts (user_id) where active;

alter table public.saved_product_alerts enable row level security;
drop policy if exists saved_alerts_own_select on public.saved_product_alerts;
create policy saved_alerts_own_select on public.saved_product_alerts
  for select using (user_id = auth.uid()::text);
drop policy if exists saved_alerts_own_insert on public.saved_product_alerts;
create policy saved_alerts_own_insert on public.saved_product_alerts
  for insert with check (user_id = auth.uid()::text);
drop policy if exists saved_alerts_own_update on public.saved_product_alerts;
create policy saved_alerts_own_update on public.saved_product_alerts
  for update using (user_id = auth.uid()::text);
drop policy if exists saved_alerts_own_delete on public.saved_product_alerts;
create policy saved_alerts_own_delete on public.saved_product_alerts
  for delete using (user_id = auth.uid()::text);

-- 8. Creator 100 status list (Part 13/24 recruitment incentive).
create table if not exists public.creator_100 (
  user_id text primary key,
  rank integer,
  "joinedAt" timestamptz not null default now()
);

alter table public.creator_100 enable row level security;
drop policy if exists creator_100_select on public.creator_100;
create policy creator_100_select on public.creator_100
  for select using (true);
drop policy if exists creator_100_admin_all on public.creator_100;
create policy creator_100_admin_all on public.creator_100
  for all using (is_admin()) with check (is_admin());

-- 9. upsert_product_from_link: normalize a ProductLink into the catalog.
--    Keyed by md5 of the sanitized URL so repeated links aggregate.
create or replace function public.upsert_product_from_link(p_product_link_id text)
returns text
language plpgsql
security definer
set search_path to 'public', 'pg_temp'
as $function$
declare
  v_link record;
  v_hash text;
  v_product_id text;
  v_price numeric;
begin
  select pl.*, v."categoryId" as video_category_id
  into v_link
  from public."ProductLink" pl
  join public."Video" v on v.id = pl."videoId"
  where pl.id = p_product_link_id;

  if not found then
    return null;
  end if;

  v_hash := md5(v_link.url);

  select id into v_product_id from public."Product" where "urlHash" = v_hash;

  if v_product_id is null then
    v_product_id := gen_random_uuid()::text;
    v_price := v_link.price::numeric;
    insert into public."Product"
      (id, "urlHash", "canonicalUrl", title, "imageUrl", "priceMin", "priceMax", "storeName", "categoryId", "videoCount")
    values
      (v_product_id, v_hash, v_link.url, v_link.title, v_link."imageUrl",
       v_price, v_price, v_link."storeName", v_link.video_category_id, 1);
  else
    update public."Product"
    set "videoCount" = "videoCount" + 1,
        "priceMin" = least(coalesce("priceMin", v_link.price::numeric), coalesce(v_link.price::numeric, "priceMin")),
        "priceMax" = greatest(coalesce("priceMax", v_link.price::numeric), coalesce(v_link.price::numeric, "priceMax")),
        "updatedAt" = now()
    where id = v_product_id;
  end if;

  update public."ProductLink" set "productId" = v_product_id where id = p_product_link_id;

  return v_product_id;
end;
$function$;

revoke all on function public.upsert_product_from_link(text) from public;
grant execute on function public.upsert_product_from_link(text) to service_role;

-- 10. get_product_catalog_detail: aggregation page — all videos about one product.
create or replace function public.get_product_catalog_detail(p_product_id text)
returns jsonb
language sql
security definer
stable
set search_path to 'public', 'pg_temp'
as $$
  select jsonb_build_object(
    'product', jsonb_build_object(
      'id', p.id,
      'title', p.title,
      'canonicalUrl', p."canonicalUrl",
      'imageUrl', p."imageUrl",
      'priceMin', p."priceMin",
      'priceMax', p."priceMax",
      'storeName', p."storeName",
      'videoCount', p."videoCount",
      'clickCount', p."clickCount"
    ),
    'videos', coalesce((
      select jsonb_agg(j) from (
        select jsonb_build_object(
          'id', v.id,
          'title', v.title,
          'thumbnailUrl', v."thumbnailUrl",
          'duration', v.duration,
          'viewCount', v."viewCount",
          'likeCount', v."likeCount",
          'disclosure', v.disclosure,
          'contentType', v."contentType",
          'skinTypes', v."skinTypes",
          'concerns', v."concerns",
          'createdAt', v."createdAt",
          'creator', jsonb_build_object(
            'id', u.id,
            'username', u.username,
            'name', u.name,
            'image', u.image,
            'isVerified', u."isVerified"
          ),
          'productLink', jsonb_build_object(
            'id', pl.id,
            'price', pl.price,
            'goodFor', pl."goodFor",
            'skipIf', pl."skipIf",
            'isAffiliate', pl."isAffiliate"
          )
        ) as j
        from public."ProductLink" pl
        join public."Video" v on v.id = pl."videoId" and v.status = 'PUBLISHED'
        join public."User" u on u.id = v."creatorId"
        where pl."productId" = p_product_id
        order by v."createdAt" desc
        limit 50
      ) rows
    ), '[]'::jsonb),
    'alternatives', coalesce((
      select jsonb_agg(j) from (
        select jsonb_build_object(
          'id', alt.id,
          'title', alt.title,
          'priceMin', alt."priceMin",
          'imageUrl', alt."imageUrl",
          'videoCount', alt."videoCount"
        ) as j
        from public."Product" alt
        where alt."categoryId" = p."categoryId"
          and alt.id <> p.id
          and (p."priceMin" is null or alt."priceMin" <= p."priceMin")
        order by alt."videoCount" desc
        limit 6
      ) rows
    ), '[]'::jsonb)
  )
  from public."Product" p
  where p.id = p_product_id;
$$;

revoke all on function public.get_product_catalog_detail(text) from public;
grant execute on function public.get_product_catalog_detail(text) to anon, authenticated, service_role;

-- 11. get_creator_earnings_summary: portfolio stats (Part 19 commercial portfolio).
create or replace function public.get_creator_earnings_summary(p_creator_id text)
returns jsonb
language sql
security definer
stable
set search_path to 'public', 'pg_temp'
as $$
  select jsonb_build_object(
    'totalClicks', (
      select count(*) from public.interaction_events ie
      join public."Video" v on v.id = ie.video_id
      where v."creatorId" = p_creator_id and ie.event_type = 'store_click'
    ),
    'totalProductOpens', (
      select count(*) from public.interaction_events ie
      join public."Video" v on v.id = ie.video_id
      where v."creatorId" = p_creator_id and ie.event_type = 'product_open'
    ),
    'totalViews', (
      select count(*) from public.interaction_events ie
      join public."Video" v on v.id = ie.video_id
      where v."creatorId" = p_creator_id and ie.event_type = 'view'
    ),
    'earningsPaise', (
      select coalesce(sum(amount_paise), 0) from public.creator_earnings
      where creator_id = p_creator_id and event_type in ('store_click','product_open','bonus') and status <> 'REVERSED'
    ),
    'paidPaise', (
      select coalesce(sum(amount_paise), 0) from public.creator_earnings
      where creator_id = p_creator_id and event_type = 'payout' and status = 'PAID'
    ),
    'isCreator100', exists (select 1 from public.creator_100 where user_id = p_creator_id),
    'topVideos', coalesce((
      select jsonb_agg(j) from (
        select jsonb_build_object(
          'id', v.id,
          'title', v.title,
          'thumbnailUrl', v."thumbnailUrl",
          'clicks', (select count(*) from public.interaction_events ie where ie.video_id = v.id and ie.event_type = 'store_click'),
          'views', (select count(*) from public.interaction_events ie where ie.video_id = v.id and ie.event_type = 'view')
        ) as j
        from public."Video" v
        where v."creatorId" = p_creator_id and v.status = 'PUBLISHED'
        order by (select count(*) from public.interaction_events ie where ie.video_id = v.id and ie.event_type = 'store_click') desc
        limit 10
      ) rows
    ), '[]'::jsonb)
  );
$$;

revoke all on function public.get_creator_earnings_summary(text) from public;
grant execute on function public.get_creator_earnings_summary(text) to authenticated, service_role;

-- 12. get_brand_dashboard: brand VP metrics (Part 18: watch-through, product-card
--     CTR, listing click-through). Scoped to products whose brand matches.
create or replace function public.get_brand_dashboard(p_brand_user_id text)
returns jsonb
language sql
security definer
stable
set search_path to 'public', 'pg_temp'
as $$
  with brand_videos as (
    select v.id as video_id, pl.id as product_link_id, pl.title as product_title
    from public."Video" v
    join public."ProductLink" pl on pl."videoId" = v.id
    where v."creatorId" in (
      select bp."userId" from public."BrandProfile" bp where bp."userId" = p_brand_user_id
    )
       or exists (
         select 1 from public.brand_pilots bpt
         join public.brand_pilot_products bpp on bpp.pilot_id = bpt.id
         where bpt.brand_user_id = p_brand_user_id
           and lower(bpp.product_name) = lower(pl.title)
       )
  )
  select jsonb_build_object(
    'videos', coalesce((
      select jsonb_agg(j) from (
        select jsonb_build_object(
          'videoId', bv.video_id,
          'productTitle', bv.product_title,
          'views', (select count(*) from public.interaction_events ie where ie.video_id = bv.video_id and ie.event_type = 'view'),
          'productOpens', (select count(*) from public.interaction_events ie where ie.product_link_id = bv.product_link_id and ie.event_type = 'product_open'),
          'storeClicks', (select count(*) from public.interaction_events ie where ie.product_link_id = bv.product_link_id and ie.event_type = 'store_click'),
          'watchThroughPct', (
            select coalesce(round(avg(wp.pct)), 0)
            from public.watch_progress wp where wp.video_id = bv.video_id
          )
        ) as j
        from brand_videos bv
      ) rows
    ), '[]'::jsonb),
    'totals', jsonb_build_object(
      'views', (select count(*) from public.interaction_events ie join brand_videos bv on bv.video_id = ie.video_id where ie.event_type = 'view'),
      'productOpens', (select count(*) from public.interaction_events ie join brand_videos bv on bv.product_link_id = ie.product_link_id where ie.event_type = 'product_open'),
      'storeClicks', (select count(*) from public.interaction_events ie join brand_videos bv on bv.product_link_id = ie.product_link_id where ie.event_type = 'store_click')
    )
  );
$$;

revoke all on function public.get_brand_dashboard(text) from public;
grant execute on function public.get_brand_dashboard(text) to authenticated, service_role;

-- 13. get_retention_cohorts: D7 retention for kill thresholds (Parts 21, 25).
create or replace function public.get_retention_cohorts(p_weeks integer default 8)
returns jsonb
language sql
security definer
stable
set search_path to 'public', 'pg_temp'
as $$
  with cohorts as (
    select
      date_trunc('day', u."createdAt") as cohort_day,
      count(distinct u.id) as cohort_size,
      count(distinct case
        when ie.created_at between u."createdAt" + interval '1 day' and u."createdAt" + interval '8 days'
        then u.id end) as retained_d7
    from public."User" u
    left join public.interaction_events ie on ie.viewer_id = u.id
    where u."createdAt" > now() - (p_weeks * interval '7 days')
    group by 1
  )
  select jsonb_build_object(
    'cohorts', coalesce((
      select jsonb_agg(j) from (
        select jsonb_build_object(
          'day', cohort_day,
          'size', cohort_size,
          'retainedD7', retained_d7,
          'ratePct', case when cohort_size > 0 then round(100.0 * retained_d7 / cohort_size) else 0 end
        ) as j
        from cohorts
        order by cohort_day desc
      ) rows
    ), '[]'::jsonb)
  );
$$;

revoke all on function public.get_retention_cohorts(integer) from public;
grant execute on function public.get_retention_cohorts(integer) to service_role;
