-- ============================================================
-- Notification system rebuild: trigger + queue + analytics
-- Fixes:
--   1. Trigger fired send-push with invalid bearer secret
--   2. push_delivery_queue rows never processed / cleaned
--   3. Functions granted to PUBLIC (anon could call several)
--   4. No analytics / event tracking for admin stats
-- ============================================================

-- ---------- 1. Dispatch secret for trigger -> Edge Function ----------
INSERT INTO public.app_setting (key, value, updated_at)
VALUES ('push_dispatch_secret', encode(gen_random_bytes(32), 'hex'), now())
ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_at = now();

-- ---------- 2. Rewrite dispatch trigger function ----------
-- Queue row is the durable record; HTTP call is fire-and-forget (pg_net).
-- The queue processor (cron) retries failures and cleans up.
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
    WHERE notification_id = NEW."id";
    RETURN NEW;
  END IF;

  SELECT 'https://' || split_part(current_setting('request.headers', true)::json->>'host', '.', 1)
         || '.supabase.co/functions/v1/send-push'
  INTO v_url;
  IF v_url IS NULL OR v_url LIKE 'https://.supabase.co%' THEN
    v_url := 'https://zsxlcjgickerzatlzqnj.supabase.co/functions/v1/send-push';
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

-- ---------- 3. Queue processor for cron retries + cleanup ----------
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
  v_url := 'https://zsxlcjgickerzatlzqnj.supabase.co/functions/v1/send-push';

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

    -- Re-dispatch from queue (covers trigger HTTP failures)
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

    -- Optimistically mark sent; send-push re-marks failures
    UPDATE public.push_delivery_queue
    SET status = 'sent', sent_at = now(), attempts = attempts + 1
    WHERE id = v_row.id;

    queued := v_row.id; dispatched := true;
    RETURN NEXT;
  END LOOP;
END;
$function$;

-- cron: retry failed dispatches every 2 min
SELECT cron.schedule('process_push_queue', '*/2 * * * *',
  $$SELECT * FROM public.process_push_queue(50);$$)
WHERE NOT EXISTS (SELECT 1 FROM cron.job WHERE jobname = 'process_push_queue');

-- cron: drop sent/failed queue rows older than 7 days, hourly
CREATE OR REPLACE FUNCTION public.cleanup_push_queue()
RETURNS void
LANGUAGE sql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
  DELETE FROM public.push_delivery_queue
  WHERE status IN ('sent','failed') AND created_at < now() - interval '7 days';
$function$;

SELECT cron.schedule('cleanup_push_queue', '14 * * * *',
  $$SELECT public.cleanup_push_queue();$$)
WHERE NOT EXISTS (SELECT 1 FROM cron.job WHERE jobname = 'cleanup_push_queue');

-- ---------- 4. Lock down PUBLIC EXECUTE grants ----------
REVOKE EXECUTE ON FUNCTION public.get_my_notification_preferences() FROM anon, PUBLIC;
REVOKE EXECUTE ON FUNCTION public.get_unread_notification_count() FROM anon, PUBLIC;
REVOKE EXECUTE ON FUNCTION public.set_my_notification_preferences(boolean, boolean, boolean, boolean, boolean, boolean, boolean, boolean, boolean, boolean, boolean, boolean) FROM anon, PUBLIC;
REVOKE EXECUTE ON FUNCTION public.upsert_push_subscription(text, text, text, text, text) FROM anon, PUBLIC;
REVOKE EXECUTE ON FUNCTION public.dispatch_push_on_notification() FROM anon, PUBLIC;
GRANT EXECUTE ON FUNCTION public.dispatch_push_on_notification() TO service_role;
GRANT EXECUTE ON FUNCTION public.process_push_queue(int) TO service_role;

-- ---------- 5. Analytics event table ----------
CREATE TABLE IF NOT EXISTS public.notification_events (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  notification_id text NOT NULL,
  user_id       text NOT NULL,
  event_type    text NOT NULL CHECK (event_type IN ('shown','opened','clicked','dismissed')),
  channel       text NOT NULL DEFAULT 'web',
  created_at    timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_notification_events_notif
  ON public.notification_events (notification_id, event_type);
CREATE INDEX IF NOT EXISTS idx_notification_events_user
  ON public.notification_events (user_id, created_at DESC);
ALTER TABLE public.notification_events ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.notification_events FROM anon, authenticated;

-- Edge Function (service role) records SHOWN; clients report OPENED/CLICKED
CREATE OR REPLACE FUNCTION public.record_notification_event(
  p_notification_id text, p_event_type text, p_channel text DEFAULT 'web'
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
  v_uid text := auth.uid()::text;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Not authenticated';
  END IF;
  IF p_event_type NOT IN ('shown','opened','clicked','dismissed') THEN
    RAISE EXCEPTION 'Invalid event type';
  END IF;
  INSERT INTO public.notification_events (notification_id, user_id, event_type, channel)
  VALUES (p_notification_id, v_uid, p_event_type, p_channel);
END;
$function$;
REVOKE EXECUTE ON FUNCTION public.record_notification_event(text, text, text) FROM anon, PUBLIC;
GRANT EXECUTE ON FUNCTION public.record_notification_event(text, text, text) TO authenticated;

-- ---------- 6. Admin analytics RPC ----------
CREATE OR REPLACE FUNCTION public.get_notification_broadcast_stats(p_limit int DEFAULT 20)
RETURNS TABLE (
  notification_id text,
  title text,
  created_at timestamptz,
  audience bigint,
  push_sent bigint,
  push_opened bigint,
  push_clicked bigint,
  inapp_total bigint,
  inapp_read bigint
)
LANGUAGE sql
SECURITY DEFINER
SET search_path TO 'public'
STABLE
AS $function$
  SELECT
    n.id,
    max(n.title),
    max(n."createdAt")::timestamptz,
    count(DISTINCT n."userId"),
    count(DISTINCT q.id) FILTER (WHERE q.status = 'sent'),
    (SELECT count(DISTINCT e.user_id) FROM notification_events e
      WHERE e.notification_id = n.id AND e.event_type = 'opened'),
    (SELECT count(DISTINCT e.user_id) FROM notification_events e
      WHERE e.notification_id = n.id AND e.event_type = 'clicked'),
    count(DISTINCT n."userId"),
    count(DISTINCT n."userId") FILTER (WHERE n."isRead")
  FROM "Notification" n
  LEFT JOIN push_delivery_queue q ON q.notification_id = n.id
  WHERE n.type = 'broadcast'
  GROUP BY n.id
  ORDER BY max(n."createdAt") DESC
  LIMIT greatest(least(coalesce(p_limit, 20), 100), 1);
$function$;
REVOKE EXECUTE ON FUNCTION public.get_notification_broadcast_stats(int) FROM anon, PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_notification_broadcast_stats(int) TO service_role;

-- Backfill: old LIKE/COMMENT/FOLLOW rows have no data payload; leave null
-- (activity UI falls back to /activity)
