-- 20260905101502_ha16_dispatch_trigger_retry.sql
-- H-A16 (trigger half; processor half is in 20260905101501): the
-- dispatch_push_on_notification() failure paths were terminal — a missing
-- dispatch secret marked the queue row 'failed' on first sight, and a pg_net
-- raise aborted the whole Notification INSERT (losing the notification too).
-- Fix: failed dispatches return to pending with attempts+1 and exponential
-- backoff (next_attempt_at), going 'failed' ONLY when attempts>=5. The pg_net
-- POST is wrapped so a transport error marks the queue row (pending+backoff)
-- instead of aborting the notification insert. GF-04 LIKE-dedupe + edge URL
-- lookup preserved verbatim.
-- Trigger body based on 20260905100800_gf04_like_notification_dedupe.sql.
-- Apply via Supabase SQL editor / supabase MCP. NOT safe for prisma db push.
-- Rollback: re-apply 20260905100800 dispatch_push_on_notification().

CREATE OR REPLACE FUNCTION public.dispatch_push_on_notification()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'extensions'
AS $function$
DECLARE
  v_secret text;
  v_url text;
  v_existing text;
BEGIN
  -- GF-04: duplicate LIKE collapse (data.videoId path only; legacy LIKE rows
  -- carry no videoId and fall through unchanged — see follow-up).
  IF NEW."type" = 'LIKE' AND (NEW."data" ? 'videoId') THEN
    SELECT n."id" INTO v_existing
      FROM public."Notification" n
     WHERE n."userId" = NEW."userId"
       AND n."type" = 'LIKE'
       AND n."isRead" = false
       AND (n."data"->>'videoId') = (NEW."data"->>'videoId')
       AND n."createdAt" > now() - interval '24 hours'
       AND n."id" <> NEW."id"
     ORDER BY n."createdAt" DESC
     LIMIT 1;
    IF FOUND THEN
      DELETE FROM public."Notification" WHERE "id" = NEW."id";
      UPDATE public."Notification" SET "createdAt" = now() WHERE "id" = v_existing;
      RETURN NEW;
    END IF;
  END IF;

  INSERT INTO public.push_delivery_queue (notification_id, user_id, channel)
  VALUES (NEW."id", NEW."userId", 'web')
  ON CONFLICT DO NOTHING;

  SELECT value INTO v_secret FROM public.app_setting WHERE key = 'push_dispatch_secret';
  IF v_secret IS NULL THEN
    UPDATE public.push_delivery_queue
    SET attempts = attempts + 1,
        last_error = 'dispatch secret missing',
        next_attempt_at = now() + make_interval(mins => least(power(2, least(attempts + 1, 6))::int, 60)),
        status = CASE WHEN attempts + 1 >= 5 THEN 'failed' ELSE 'pending' END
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

  BEGIN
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
  EXCEPTION WHEN OTHERS THEN
    UPDATE public.push_delivery_queue
    SET attempts = attempts + 1,
        last_error = 'dispatch error: ' || left(coalesce(sqlerrm, 'unknown'), 200),
        next_attempt_at = now() + make_interval(mins => least(power(2, least(attempts + 1, 6))::int, 60)),
        status = CASE WHEN attempts + 1 >= 5 THEN 'failed' ELSE 'pending' END
    WHERE notification_id = NEW."id" AND status = 'pending';
    RETURN NEW;
  END;

  RETURN NEW;
END;
$function$;

revoke all on function public.dispatch_push_on_notification() from public;
revoke all on function public.dispatch_push_on_notification() from anon, authenticated;
grant execute on function public.dispatch_push_on_notification() to service_role;
