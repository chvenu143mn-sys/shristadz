-- 202611091003_brand_deal_stats.sql
--
-- Brand deal analytics (design spec 2026-11-09): per-deal aggregates, lifetime
-- curves (days since publish), and overall returning-shopper rate. Events are
-- resolved through ProductLink.dealId → Deal (brand-owned). Ownership-guarded.

create or replace function public.brand_deal_stats(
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
  v_deal_ids text[];
  v_result jsonb;
begin
  if p_user_id is null then
    raise exception 'user required';
  end if;

  if v_actor is distinct from p_user_id
     and not exists (select 1 from public."User" u where u.id = v_actor and u.role in ('ADMIN')) then
    raise exception 'Forbidden';
  end if;

  select coalesce(array_agg(distinct d.id), '{}') into v_deal_ids
    from public."Deal" d
   where d."brandId" = p_user_id;

  select jsonb_build_object(
    'overall', jsonb_build_object(
      'impressions', (select count(*)::bigint from public.interaction_events e join public."ProductLink" pl on pl.id = e.product_link_id where pl."dealId" = any (v_deal_ids) and e.event_type = 'product_impression' and e.created_at >= p_since),
      'opens', (select count(*)::bigint from public.interaction_events e join public."ProductLink" pl on pl.id = e.product_link_id where pl."dealId" = any (v_deal_ids) and e.event_type = 'product_open' and e.created_at >= p_since),
      'clicks', (select count(*)::bigint from public.interaction_events e join public."ProductLink" pl on pl.id = e.product_link_id where pl."dealId" = any (v_deal_ids) and e.event_type = 'store_click' and e.created_at >= p_since),
      'coupons', (select count(*)::bigint from public.interaction_events e join public."ProductLink" pl on pl.id = e.product_link_id where pl."dealId" = any (v_deal_ids) and e.event_type = 'coupon_copy' and e.created_at >= p_since),
      'returningShopperPct', (
        select case when sum(t.total_opens) > 0
               then round(100 * sum(t.repeat_opens) / nullif(sum(t.total_opens), 0))::int else 0 end
          from (
            select count(*)::bigint as total_opens,
                   count(*) filter (where e.viewer_id in (
                     select e2.viewer_id from public.interaction_events e2
                      join public."ProductLink" pl2 on pl2.id = e2.product_link_id
                     where pl2."dealId" = any (v_deal_ids)
                       and e2.event_type = 'product_open'
                       and e2.created_at >= p_since
                       and e2.viewer_id is not null
                     group by e2.viewer_id
                     having count(*) > 1
                   ))::bigint as repeat_opens
              from public.interaction_events e
              join public."ProductLink" pl on pl.id = e.product_link_id
             where pl."dealId" = any (v_deal_ids)
               and e.event_type = 'product_open'
               and e.created_at >= p_since
               and e.viewer_id is not null
          ) t
      )
    ),
    'deals', (
      select coalesce(jsonb_agg(row_to_jsonb(d) order by d.published_at desc), '[]'::jsonb)
        from (
          select dl.id as deal_id,
                 dl.title,
                 dl.status,
                 dl."startsAt" as starts_at,
                 dl."endsAt" as ends_at,
                 dl."createdAt" as published_at,
                 (select count(*)::bigint from public.interaction_events e join public."ProductLink" pl on pl.id = e.product_link_id where pl."dealId" = dl.id and e.event_type = 'product_impression' and e.created_at >= p_since) as impressions,
                 (select count(*)::bigint from public.interaction_events e join public."ProductLink" pl on pl.id = e.product_link_id where pl."dealId" = dl.id and e.event_type = 'product_open' and e.created_at >= p_since) as opens,
                 (select count(*)::bigint from public.interaction_events e join public."ProductLink" pl on pl.id = e.product_link_id where pl."dealId" = dl.id and e.event_type = 'store_click' and e.created_at >= p_since) as clicks,
                 (select count(*)::bigint from public.interaction_events e join public."ProductLink" pl on pl.id = e.product_link_id where pl."dealId" = dl.id and e.event_type = 'coupon_copy' and e.created_at >= p_since) as coupons,
                 (select coalesce(jsonb_agg(row_to_jsonb(l) order by l.day_offset), '[]'::jsonb)
                    from (
                      select ((e.created_at - dl."createdAt") / interval '1 day')::int as day_offset,
                             count(*) filter (where e.event_type = 'product_impression')::bigint as impressions,
                             count(*) filter (where e.event_type = 'product_open')::bigint as opens
                        from public.interaction_events e
                        join public."ProductLink" pl on pl.id = e.product_link_id
                       where pl."dealId" = dl.id
                         and e.created_at >= dl."createdAt"
                         and e.created_at >= p_since
                       group by 1
                    ) l
                 ) as lifetime
            from public."Deal" dl
           where dl.id = any (v_deal_ids)
        ) d
    )
  ) into v_result;

  return v_result;
end;
$function$;

comment on function public.brand_deal_stats is
  'Brand deal analytics (aggregates + lifetime curves + returning shoppers). Ownership-guarded.';

revoke all on function public.brand_deal_stats(text, timestamptz) from public, anon;
grant execute on function public.brand_deal_stats(text, timestamptz) to authenticated, service_role;
