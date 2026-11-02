-- 20261005_deals_sql_hardening.sql — final-review minors M1 + M3
--
-- M1: deal_in_window() was declared IMMUTABLE while calling now(); a
--     time-varying predicate cannot be immutable (the planner may
--     constant-fold it into a stale literal). Re-declared STABLE, which
--     is what the body promises: constant within a statement, changing
--     across statements. Safe to replace: no index expression or CHECK
--     constraint depends on it (only RLS policy + two function bodies).
--
-- M3: get_deals() fed p_q raw into ilike, so a needle containing '%' or
--     '_' acted as a LIKE wildcard (live probe before this migration:
--     p_q='%' matched every active deal, including titles with no '%'
--     character). The needle is now backslash-escaped, so only literal
--     matches count; plain needles are unaffected.
--
-- Applied via supabase apply_migration (name: deals_sql_hardening).
--
-- Rollback:
--   re-run the deal_in_window / get_deals bodies from 202610020001_deals.sql

create or replace function public.deal_in_window(p_status text, p_starts timestamptz, p_ends timestamptz)
returns boolean
language sql
stable
as $$
  select p_status = 'ACTIVE'
    and (p_starts is null or p_starts <= now())
    and (p_ends is null or p_ends > now());
$$;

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
    and (p_q is null
         or d.title ilike '%' || replace(replace(replace(p_q, '\', '\\'), '%', '\%'), '_', '\_') || '%' escape '\')
  order by d."createdAt" desc
  limit least(greatest(coalesce(p_limit, 24), 1), 60)
  offset greatest(coalesce(p_offset, 0), 0);
$$;
