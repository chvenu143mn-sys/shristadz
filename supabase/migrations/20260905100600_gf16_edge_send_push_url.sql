-- 20260905100600_gf16_edge_send_push_url.sql
-- GF-16: app_setting 'edge_send_push_url' used by dispatch_push_on_notification()
-- and process_push_queue() instead of the hardcoded host (derivation kept as fallback).
-- Bodies copied from 202608300001_notification_system_rebuild.sql.
-- Apply via Supabase SQL editor / supabase MCP. NOT safe for prisma db push.
-- Rollback: delete from public.app_setting where key = 'edge_send_push_url'; re-apply 202608300001 bodies.

insert into public.app_setting (key, value, updated_at)
values ('edge_send_push_url', 'https://zsxlcjgickerzatlzqnj.supabase.co/functions/v1/send-push', now())
on conflict (key) do nothing;

CREATE OR REPLACE FUNCTION public.dispatch_push_on_notification()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'extensions'
AS $function$
DECLARE
  v_secret text;
  v_url text;
BEGIN
  INSERT INTO public.push_delivery_queue (notification_id, user_id, channel)
  VALUES (NEW."id", NEW."userId", 'web')
  ON CONFLICT DO NOTHING;

  SELECT value INTO v_secret FROM public.app_setting WHERE key = 'push_dispatch_secret';
  IF v_secret IS NULL THEN
    UPDATE public.push_delivery_queue
    SET status = 'failed', last_error = 'dispatch secret missing'
    WHERE notification_id = NEW."id" AND status = 'pending';
    RETURN NEW;
  END IF;

  SELECT value INTO v_url FROM public.app_setting WHERE key = 'edge_send_push_url';
  IF v_url IS NULL THEN
    SELECT 'https://' || split_part(current_setting('request.headers', true)::json->>'host', '.', 1)
           || '.supabase.co/functions/v1/send-push'
    INTO v_url;
    IF v_url IS NULL OR v_url LIKE 'https://.supabase.co%' THEN
      v_url := 'https://zsxlcjgickerzatlzqnj.supabase.co/functions/v1/send-push';
    END IF;
  END IF;

  PERFORM net.http_post(
    url := v_url,
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'Authorization', 'Bearer ' || v_secret
    ),
    body := jsonb_build_object(
      'notification_id', NEW."id",
      'user_id', NEW."userId",
      'type', NEW."type",
      'title', NEW."title",
      'body', NEW."body",
      'data', COALESCE(NEW."data", '{}'::jsonb)
    ),
    timeout_milliseconds := 8000
  );

  RETURN NEW;
END;
$function$;

CREATE OR REPLACE FUNCTION public.process_push_queue(p_batch int DEFAULT 50)
RETURNS TABLE(queued uuid, dispatched bool)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'extensions'
AS $function$
DECLARE
  v_row record;
  v_secret text;
  v_url text;
  v_resp int;
BEGIN
  SELECT value INTO v_secret FROM public.app_setting WHERE key = 'push_dispatch_secret';
  SELECT value INTO v_url FROM public.app_setting WHERE key = 'edge_send_push_url';
  IF v_url IS NULL THEN
    v_url := 'https://zsxlcjgickerzatlzqnj.supabase.co/functions/v1/send-push';
  END IF;

  FOR v_row IN
    SELECT * FROM public.push_delivery_queue
    WHERE status = 'pending'
      AND next_attempt_at <= now()
      AND attempts < 5
    ORDER BY created_at
    LIMIT greatest(least(coalesce(p_batch, 50), 200), 1)
    FOR UPDATE SKIP LOCKED
  LOOP
    IF v_secret IS NULL THEN
      UPDATE public.push_delivery_queue
      SET status = 'failed', last_error = 'dispatch secret missing', attempts = attempts + 1
      WHERE id = v_row.id;
      queued := v_row.id; dispatched := false;
      RETURN NEXT;
      CONTINUE;
    END IF;

    PERFORM net.http_post(
      url := v_url,
      headers := jsonb_build_object(
        'Content-Type', 'application/json',
        'Authorization', 'Bearer ' || v_secret
      ),
      body := jsonb_build_object(
        'notification_id', v_row.notification_id,
        'user_id', v_row.user_id,
        'channel_hint', 'queue_retry'
      ),
      timeout_milliseconds := 8000
    );

    UPDATE public.push_delivery_queue
    SET status = 'sent', sent_at = now(), attempts = attempts + 1
    WHERE id = v_row.id;

    queued := v_row.id; dispatched := true;
    RETURN NEXT;
  END LOOP;
END;
$function$;

revoke execute on function public.dispatch_push_on_notification() from anon, public;
grant execute on function public.dispatch_push_on_notification() to service_role;
grant execute on function public.process_push_queue(int) to service_role;
