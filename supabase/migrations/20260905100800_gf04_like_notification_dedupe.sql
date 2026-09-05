-- 20260905100800_gf04_like_notification_dedupe.sql
-- GF-04: collapse duplicate unread LIKE notifications per (userId, videoId) within
-- 24h: touch the existing row instead of queueing another push. Based on the M7
-- (edge_send_push_url) dispatch body — apply M7 first or the URL lookup is lost.
-- Apply via Supabase SQL editor / supabase MCP. NOT safe for prisma db push.
-- Rollback: re-apply 20260905100600 dispatch_push_on_notification() (no dedupe).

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

revoke execute on function public.dispatch_push_on_notification() from anon, public;
grant execute on function public.dispatch_push_on_notification() to service_role;

-- FOLLOW-UP: toggle_like/add_comment/toggle_follow write LIKE/COMMENT/FOLLOW rows
-- with NO data payload, so the videoId collapse above is inert until they store
-- data = {"actorId","videoId"}. Wire that first for GF-04 to take effect.
