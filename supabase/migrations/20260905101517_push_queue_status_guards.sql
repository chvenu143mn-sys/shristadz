-- 20260905101517_push_queue_status_guards.sql
-- Red-team follow-up: process_push_queue's three UPDATEs matched
-- WHERE id = v_row.id with no status predicate, so a concurrent Edge outcome
-- callback (which guards on status='pending') could lose a last-writer race
-- and resurrect a sent/failed row to pending (duplicate push). Narrow window,
-- same fix in all three branches: only transition out of pending.
-- Body otherwise verbatim from 20260905101501.
-- Apply via Supabase SQL editor / supabase MCP. NOT safe for prisma db push.
-- Rollback: re-apply 20260905101501 process_push_queue.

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
      SET attempts = attempts + 1,
          last_error = 'dispatch secret missing',
          next_attempt_at = now() + make_interval(mins => least(power(2, least(attempts + 1, 6))::int, 60)),
          status = CASE WHEN attempts + 1 >= 5 THEN 'failed' ELSE 'pending' END
      WHERE id = v_row.id AND status = 'pending';
      queued := v_row.id; dispatched := false;
      RETURN NEXT;
      CONTINUE;
    END IF;

    BEGIN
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
    EXCEPTION WHEN OTHERS THEN
      UPDATE public.push_delivery_queue
      SET attempts = attempts + 1,
          last_error = 'dispatch error: ' || left(coalesce(sqlerrm, 'unknown'), 200),
          next_attempt_at = now() + make_interval(mins => least(power(2, least(attempts + 1, 6))::int, 60)),
          status = CASE WHEN attempts + 1 >= 5 THEN 'failed' ELSE 'pending' END
      WHERE id = v_row.id AND status = 'pending';
      queued := v_row.id; dispatched := false;
      RETURN NEXT;
      CONTINUE;
    END;

    UPDATE public.push_delivery_queue
    SET attempts = attempts + 1,
        last_error = CASE WHEN attempts + 1 >= 5
          THEN 'dispatch unconfirmed after max attempts' ELSE NULL END,
        next_attempt_at = now() + make_interval(mins => least(power(2, least(attempts + 1, 6))::int, 60)),
        status = CASE WHEN attempts + 1 >= 5 THEN 'failed' ELSE 'pending' END
    WHERE id = v_row.id AND status = 'pending';

    queued := v_row.id; dispatched := true;
    RETURN NEXT;
  END LOOP;
END;
$function$;

revoke all on function public.process_push_queue(int) from public;
revoke all on function public.process_push_queue(int) from anon, authenticated;
grant execute on function public.process_push_queue(int) to service_role;
