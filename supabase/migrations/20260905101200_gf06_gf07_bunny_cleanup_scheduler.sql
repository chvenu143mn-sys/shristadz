-- 20260905101200_gf06_gf07_bunny_cleanup_scheduler.sql
-- GF-06/GF-07 follow-up: schedule the Bunny orphan reaper. A pg_cron job calls
-- invoke_edge_bunny_cleanup() every 6h, which POSTs to the `bunny-cleanup` Edge
-- Function (supabase/functions/bunny-cleanup). The Edge Function drains
-- VideoUpload status='expired' rows and the videos_pending_bunny_delete view.
-- The shared secret is generated HERE (real randomness, not a placeholder) and
-- must be copied into the Edge Function env as EDGE_CLEANUP_SECRET (dashboard
-- or `supabase secrets set`). The invoker no-ops until both settings exist.
-- Apply via Supabase SQL editor / supabase MCP. NOT safe for prisma db push.
-- Rollback: select cron.unschedule('bunny-cleanup');

insert into public.app_setting (key, value, updated_at)
values ('edge_cleanup_url', 'https://zsxlcjgickerzatlzqnj.supabase.co/functions/v1/bunny-cleanup', now())
on conflict (key) do nothing;

insert into public.app_setting (key, value, updated_at)
values ('edge_cleanup_secret', encode(gen_random_bytes(32), 'hex'), now())
on conflict (key) do nothing;

create or replace function public.invoke_edge_bunny_cleanup()
returns void
language plpgsql
security definer
set search_path to 'public', 'pg_temp'
as $function$
declare
  v_url text;
  v_secret text;
begin
  select "value" into v_url from public.app_setting where key = 'edge_cleanup_url';
  select "value" into v_secret from public.app_setting where key = 'edge_cleanup_secret';
  if v_url is null or v_secret is null then
    return;
  end if;
  perform net.http_post(
    url := v_url,
    headers := jsonb_build_object('Authorization', 'Bearer ' || v_secret, 'Content-Type', 'application/json'),
    body := '{}'::jsonb,
    timeout_milliseconds := 20000
  );
end;
$function$;

revoke all on function public.invoke_edge_bunny_cleanup() from public;
grant execute on function public.invoke_edge_bunny_cleanup() to service_role;

select cron.schedule(
  'bunny-cleanup',
  '17 */6 * * *',
  $$select public.invoke_edge_bunny_cleanup();$$
)
where not exists (select 1 from cron.job where jobname = 'bunny-cleanup');
