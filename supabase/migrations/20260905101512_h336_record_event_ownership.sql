-- 20260905101512_h336_record_event_ownership.sql
-- H3-36: record_notification_event inserted an analytics row for ANY caller-
-- supplied notification id with no ownership check — a client could spam
-- junk rows against other users' notification ids (polluting broadcast stats).
-- Fix: verify the target Notification exists AND its "userId" is the caller;
-- raise otherwise. Signature unchanged.
-- Body based on 202608300001_notification_system_rebuild.sql
-- record_notification_event.
-- Apply via Supabase SQL editor / supabase MCP. NOT safe for prisma db push.
-- Rollback: re-apply 202608300001 record_notification_event.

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
  v_owner text;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Not authenticated';
  END IF;
  IF p_event_type NOT IN ('shown','opened','clicked','dismissed') THEN
    RAISE EXCEPTION 'Invalid event type';
  END IF;
  SELECT "userId" INTO v_owner
    FROM public."Notification"
   WHERE "id" = p_notification_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Notification not found';
  END IF;
  IF v_owner IS DISTINCT FROM v_uid THEN
    RAISE EXCEPTION 'Forbidden';
  END IF;
  INSERT INTO public.notification_events (notification_id, user_id, event_type, channel)
  VALUES (p_notification_id, v_uid, p_event_type, p_channel);
END;
$function$;

REVOKE EXECUTE ON FUNCTION public.record_notification_event(text, text, text) FROM anon, PUBLIC;
GRANT EXECUTE ON FUNCTION public.record_notification_event(text, text, text) TO authenticated;
