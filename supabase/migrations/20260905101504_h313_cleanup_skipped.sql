-- 20260905101504_h313_cleanup_skipped.sql
-- H3-13: cleanup_push_queue only deleted status IN ('sent','failed'), so
-- 'skipped' rows (preference_off / no_subscriptions outcomes written by the
-- send-push Edge Function) accumulated forever. Extend the sweep to 'skipped'
-- rows older than 7 days; sent/failed behavior unchanged.
-- Body based on 202608300001_notification_system_rebuild.sql cleanup_push_queue.
-- Apply via Supabase SQL editor / supabase MCP. NOT safe for prisma db push.
-- Rollback: re-apply 202608300001 cleanup_push_queue (sent/failed only).

CREATE OR REPLACE FUNCTION public.cleanup_push_queue()
RETURNS void
LANGUAGE sql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
  DELETE FROM public.push_delivery_queue
  WHERE status IN ('sent','failed','skipped') AND created_at < now() - interval '7 days';
$function$;
