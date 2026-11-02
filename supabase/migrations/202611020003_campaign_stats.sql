-- 202611020003_campaign_stats.sql
--
-- Campaign outcome analytics (spec Part 13G / Part 14): per-campaign
-- aggregates over the real delivery ledger. Never treats provider acceptance
-- as display; distinguishes created vs delivered vs accepted vs opened vs
-- clicked vs in-app read.
--
-- Forward-only and idempotent: safe to re-run.

create or replace function public.get_campaign_stats()
returns table (
  campaign_id    uuid,
  title          text,
  status         text,
  created_at     timestamp with time zone,
  notifications   bigint,
  inapp_read     bigint,
  deliveries      bigint,
  accepted        bigint,
  failed          bigint,
  opened          bigint,
  clicked         bigint
)
language sql
stable
security definer
set search_path to 'public'
as $function$
  select
    c.id as campaign_id,
    c.title,
    c.status,
    c.created_at,
    count(distinct n.id) as notifications,
    count(distinct n.id) filter (where n."isRead") as inapp_read,
    count(distinct d.id) as deliveries,
    count(distinct d.id) filter (where d.state = 'ACCEPTED') as accepted,
    count(distinct d.id) filter (where d.state = 'FAILED') as failed,
    count(distinct d.id) filter (where d.opened_at is not null) as opened,
    count(distinct d.id) filter (where d.clicked_at is not null) as clicked
  from public.notification_campaigns c
  left join public."Notification" n on n.data->>'campaignId' = c.id::text
  left join public.notification_deliveries d on d.notification_id = n.id
  group by c.id, c.title, c.status, c.created_at
  order by c.created_at desc;
$function$;

comment on function public.get_campaign_stats is
  'Per-campaign delivery/engagement aggregates. Admin-only.';

revoke all on function public.get_campaign_stats() from public, anon, authenticated;
grant execute on function public.get_campaign_stats() to service_role;
