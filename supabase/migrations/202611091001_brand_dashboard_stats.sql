-- 202611091001_brand_dashboard_stats.sql
--
-- User-facing brand dashboard (design spec 2026-11-09). One SECURITY DEFINER
-- RPC that aggregates the brand's own product performance from the
-- interaction_events ledger, scoped to the owning brand (or any admin).
--
-- Event vocabulary (verified against the ingestion allowlist in
-- 202610140001_secure_event_ingestion.sql): product_impression, product_open,
-- store_click, coupon_copy.
--
-- Ownership guard: the caller (auth.uid()) must BE the brand (p_user_id) or an
-- ADMIN. This mirrors the touch_notification_delivery_engagement pattern.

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

  -- Ownership guard
  if v_actor is distinct from p_user_id
     and not exists (
       select 1 from public."User" u
        where u.id = v_actor
          and u.role in ('ADMIN')
     ) then
    raise exception 'Forbidden';
  end if;

  -- The brand's own product links (brandId is the canonical owner; createdBy
  -- is the fallback for legacy rows).
  select coalesce(array_agg(distinct pl.id), '{}') into v_product_ids
    from public."ProductLink" pl
   where pl."brandId" = p_user_id
      or pl."createdBy" = p_user_id;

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
  'Brand-owned product analytics from interaction_events (impressions/opens/clicks/coupons), ownership-guarded.';

revoke all on function public.brand_dashboard_stats(text, timestamptz) from public, anon;
grant execute on function public.brand_dashboard_stats(text, timestamptz) to authenticated, service_role;

-- Supporting index for the brand dashboard scans (idempotent).
create index if not exists idx_interaction_events_product_link_created
  on public.interaction_events (product_link_id, event_type, created_at);
