-- 20260905101501_ha15_push_queue_no_optimistic_sent.sql
-- H-A15 (+ processor half of H-A16): process_push_queue marked every dispatched
-- row 'sent' optimistically right after the fire-and-forget pg_net POST, so
-- Edge send-push failures were invisible and rows never retried.
-- Fix: pg_net http_post is fire-and-forget (returns a request id; no 2xx is
-- observable synchronously), so the processor NEVER marks 'sent' itself. A
-- successful dispatch keeps the row pending with attempts+1 and exponential
-- backoff; the send-push Edge outcome callback is the record of truth for the
-- sent/skipped/failed transition. Dispatch errors (pg_net raise) and the
-- missing-secret branch return the row to pending with attempts+1 + backoff,
-- going 'failed' ONLY when attempts>=5. SKIP LOCKED + batch cap preserved.
-- Processor body based on 20260905100600_gf16_edge_send_push_url.sql.
-- Apply via Supabase SQL editor / supabase MCP. NOT safe for prisma db push.
-- Rollback: re-apply 20260905100600 process_push_queue.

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
      WHERE id = v_row.id;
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
      WHERE id = v_row.id;
      queued := v_row.id; dispatched := false;
      RETURN NEXT;
      CONTINUE;
    END;

    -- H-A15: no optimistic 'sent' — the Edge outcome callback owns that
    -- transition. Stay pending with backoff; cap at attempts>=5 -> 'failed'.
    UPDATE public.push_delivery_queue
    SET attempts = attempts + 1,
        last_error = CASE WHEN attempts + 1 >= 5
          THEN 'dispatch unconfirmed after max attempts' ELSE NULL END,
        next_attempt_at = now() + make_interval(mins => least(power(2, least(attempts + 1, 6))::int, 60)),
        status = CASE WHEN attempts + 1 >= 5 THEN 'failed' ELSE 'pending' END
    WHERE id = v_row.id;

    queued := v_row.id; dispatched := true;
    RETURN NEXT;
  END LOOP;
END;
$function$;

revoke all on function public.process_push_queue(int) from public;
revoke all on function public.process_push_queue(int) from anon, authenticated;
grant execute on function public.process_push_queue(int) to service_role;
