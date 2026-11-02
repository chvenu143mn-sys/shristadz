-- 20261005_broadcast_stats_body.sql
-- FIX: admin broadcast history showed body:"" for every row — the stats RPC
-- never selected it. Add max(b.body) so the panel can render history text.
-- NOTE: the live function uses a CTE (WITH b AS ...) — this definition is
-- written on that shape, not on the older repo-file variant (which referenced
-- an outer GROUP BY expression from correlated subqueries and does not
-- compile). Return-type change requires DROP + CREATE (42P13 otherwise).
-- Backward compatible for callers: additive column only.
-- Apply via Supabase SQL editor / supabase MCP. NOT safe for prisma db push.
-- Rollback: DROP FUNCTION public.get_notification_broadcast_stats(int), then
-- re-apply the prior definition from migration history.

DROP FUNCTION IF EXISTS public.get_notification_broadcast_stats(int);

CREATE FUNCTION public.get_notification_broadcast_stats(p_limit int DEFAULT 20)
RETURNS TABLE (
  notification_id text,
  title text,
  body text,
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
  WITH b AS (
    SELECT
      coalesce(n.data->>'batchId', n.id) AS bid,
      n.id,
      n."userId",
      n.title,
      n.body,
      n."createdAt",
      n."isRead"
    FROM "Notification" n
    WHERE n.type = 'broadcast'
  )
  SELECT
    b.bid,
    max(b.title),
    max(b.body),
    max(b."createdAt")::timestamptz,
    count(DISTINCT b."userId"),
    count(DISTINCT q.id) FILTER (WHERE q.status = 'sent'),
    (SELECT count(DISTINCT e.user_id) FROM notification_events e
      WHERE e.notification_id IN (SELECT b2.id FROM b b2 WHERE b2.bid = b.bid)
        AND e.event_type = 'opened'),
    (SELECT count(DISTINCT e.user_id) FROM notification_events e
      WHERE e.notification_id IN (SELECT b2.id FROM b b2 WHERE b2.bid = b.bid)
        AND e.event_type = 'clicked'),
    count(DISTINCT b."userId"),
    count(DISTINCT b."userId") FILTER (WHERE b."isRead")
  FROM b
  LEFT JOIN push_delivery_queue q ON q.notification_id = b.id
  GROUP BY b.bid
  ORDER BY max(b."createdAt") DESC
  LIMIT greatest(least(coalesce(p_limit, 20), 100), 1);
$function$;

REVOKE ALL ON FUNCTION public.get_notification_broadcast_stats(int) FROM public;
REVOKE EXECUTE ON FUNCTION public.get_notification_broadcast_stats(int) FROM anon, PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_notification_broadcast_stats(int) TO service_role;
