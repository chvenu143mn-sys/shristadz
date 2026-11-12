-- 202611081003_touch_notification_delivery_engagement.sql
--
-- Admin/messaging fix (audit 2026-11-08): the notification track endpoint must
-- stamp notification_deliveries.opened_at / clicked_at so campaign stats show
-- real engagement. Direct writes from the authenticated client are blocked by
-- the ledger's deny-all RLS (notification_deliveries_deny_api), so this is a
-- SECURITY DEFINER RPC (service_role-owned) with a recipient-ownership guard.
--
-- Security model:
--   * SECURITY DEFINER owned by the migration runner (postgres) so table RLS
--     does not apply.
--   * Caller must be the recipient themselves, or an ADMIN (auth.uid()).
--   * Only 'opened'/'clicked' are accepted; 'shown'/'dismissed' never touch
--     the ledger.
--   * Grants: authenticated (main app track route) + service_role (admin
--     tooling); revoked from anon/public.

create or replace function public.touch_notification_delivery_engagement(
  p_notification_id text,
  p_user_id text,
  p_event_type text
)
returns boolean
language plpgsql
security definer
set search_path to 'public'
as $function$
begin
  if p_notification_id is null or p_user_id is null then
    return false;
  end if;

  if p_event_type not in ('opened', 'clicked') then
    return false;
  end if;

  -- Ownership guard: the caller must be the recipient, or an admin.
  if auth.uid()::text is distinct from p_user_id
     and not exists (
       select 1 from public."User" u
        where u.id = auth.uid()::text
          and u.role in ('ADMIN')
     ) then
    return false;
  end if;

  if p_event_type = 'opened' then
    update public.notification_deliveries
       set opened_at = coalesce(opened_at, now())
     where notification_id = p_notification_id
       and user_id = p_user_id
       and opened_at is null;
  else
    update public.notification_deliveries
       set clicked_at = coalesce(clicked_at, now())
     where notification_id = p_notification_id
       and user_id = p_user_id
       and clicked_at is null;
  end if;

  return found;
end;
$function$;

comment on function public.touch_notification_delivery_engagement is
  'Stamps notification_deliveries engagement (opened/clicked) for the recipient or an admin.';

revoke all on function public.touch_notification_delivery_engagement(text,text,text) from public, anon;
grant execute on function public.touch_notification_delivery_engagement(text,text,text) to authenticated, service_role;
