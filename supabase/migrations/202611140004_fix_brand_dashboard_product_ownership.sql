-- 202611140004_fix_brand_dashboard_product_ownership.sql
--
-- Review remediation (2026-11-14, consolidated review, Blocker B3):
--
-- `brand_dashboard_stats` (202611091001) queried `public."ProductLink"`
-- on `"brandId"` / `"createdBy"` — columns that DO NOT EXIST on
-- ProductLink (verified in generated types + schema). The RPC would fail
-- at runtime/apply with `column pl.brandId does not exist`.
--
-- Brand ownership of products resolves through the Deal the product link
-- belongs to: ProductLink.dealId -> Deal, where Deal carries brandId
-- (canonical owner) and createdBy (legacy fallback). This mirrors the
-- sibling `brand_deal_stats` RPC (202611091003), which already joins
-- through ProductLink.dealId → Deal.
--
-- Forward-only and idempotent: safe to re-run.

create or replace function public.brand_dashboard_stats(
  p_user_id text,
  p_since timestamptz
)
returns jsonb
language plpgsql
security definer
set search_path to 'public'
as $function$
declare
  v_actor text := auth.uid()::text;
  v_product_ids text[];
  v_duration interval;
  v_prev_start timestamptz;
  v_result jsonb;
begin
  if p_user_id is null then
    raise exception 'user required';
  end if;

  -- Ownership guard: the caller must be the brand itself or an ADMIN. The
  -- RPC is directly callable by `authenticated` users via Supabase, so this
  -- check lives inside the RPC, not just at the API route.
  if v_actor is distinct from p_user_id
     and not exists (
       select 1 from public."User" u
        where u.id = v_actor
          and u.role in ('ADMIN')
     ) then
    raise exception 'Forbidden';
  end if;

  -- Clamp p_since: the API only ever sends 7/30/90-day windows, but the RPC
  -- is directly callable. Reject windows older than 366 days so a caller
  -- cannot force full-history ledger scans.
  if p_since is null then
    raise exception 'since required';
  end if;
  if p_since < now() - interval '366 days' then
    raise exception 'window too large';
  end if;

  -- The brand's own product links, resolved through the Deal they belong to
  -- (Deal.brandId canonical; Deal.createdBy fallback for legacy rows).
  select coalesce(array_agg(distinct pl.id), '{}') into v_product_ids
    from public."ProductLink" pl
    join public."Deal" d on d.id = pl."dealId"
   where d."brandId" = p_user_id
      or d."createdBy" = p_user_id;

  v_duration := now() - p_since;
  v_prev_start := p_since - v_duration;

  select jsonb_build_object(
    'totals', jsonb_build_object(
      'impressions', (select count(*)::bigint from public.interaction_events e where e.product_link_id = any (v_product_ids) and e.event_type = 'product_impression' and e.created_at >= p_since),
      'opens', (select count(*)::bigint from public.interaction_events e where e.product_link_id = any (v_product_ids) and e.event_type = 'product_open' and e.created_at >= p_since),
      'storeClicks', (select count(*)::bigint from public.interaction_events e where e.product_link_id = any (v_product_ids) and e.event_type = 'store_click' and e.created_at >= p_since),
      'couponCopies', (select count(*)::bigint from public.interaction_events e where e.product_link_id = any (v_product_ids) and e.event_type = 'coupon_copy' and e.created_at >= p_since)
    ),
    'prevTotals', jsonb_build_object(
      'impressions', (select count(*)::bigint from public.interaction_events e where e.product_link_id = any (v_product_ids) and e.event_type = 'product_impression' and e.created_at >= v_prev_start and e.created_at < p_since),
      'opens', (select count(*)::bigint from public.interaction_events e where e.product_link_id = any (v_product_ids) and e.event_type = 'product_open' and e.created_at >= v_prev_start and e.created_at < p_since),
      'storeClicks', (select count(*)::bigint from public.interaction_events e where e.product_link_id = any (v_product_ids) and e.event_type = 'store_click' and e.created_at >= v_prev_start and e.created_at < p_since),
      'couponCopies', (select count(*)::bigint from public.interaction_events e where e.product_link_id = any (v_product_ids) and e.event_type = 'coupon_copy' and e.created_at >= v_prev_start and e.created_at < p_since)
    ),
    'daily', (
      select coalesce(jsonb_agg(row_to_jsonb(d) order by d.day), '[]'::jsonb)
        from (
          select (e.created_at at time zone 'UTC')::date as day,
                 count(*) filter (where e.event_type = 'product_impression')::bigint as impressions,
                 count(*) filter (where e.event_type = 'product_open')::bigint as opens,
                 count(*) filter (where e.event_type = 'store_click')::bigint as clicks,
                 count(*) filter (where e.event_type = 'coupon_copy')::bigint as coupons
            from public.interaction_events e
           where e.product_link_id = any (v_product_ids)
             and e.created_at >= p_since
           group by 1
        ) d
    ),
    'products', (
      select coalesce(jsonb_agg(row_to_jsonb(p) order by p.opens desc), '[]'::jsonb)
        from (
          select e.product_link_id,
                 max(pl.title) as title,
                 count(*) filter (where e.event_type = 'product_impression')::bigint as impressions,
                 count(*) filter (where e.event_type = 'product_open')::bigint as opens,
                 count(*) filter (where e.event_type = 'store_click')::bigint as clicks,
                 count(*) filter (where e.event_type = 'coupon_copy')::bigint as coupons
            from public.interaction_events e
            left join public."ProductLink" pl on pl.id = e.product_link_id
           where e.product_link_id = any (v_product_ids)
             and e.created_at >= p_since
           group by e.product_link_id
        ) p
    )
  ) into v_result;

  return v_result;
end;
$function$;

comment on function public.brand_dashboard_stats is
  'Brand-owned product analytics from interaction_events (impressions/opens/clicks/coupons), ownership-guarded via Deal.brandId/createdBy.';

revoke all on function public.brand_dashboard_stats(text, timestamptz) from public, anon;
grant execute on function public.brand_dashboard_stats(text, timestamptz) to authenticated, service_role;
