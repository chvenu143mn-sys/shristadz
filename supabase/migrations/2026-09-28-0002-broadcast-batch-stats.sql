-- Broadcast history stats: group per BROADCAST (batch), not per recipient row.
-- POST /api/notifications inserts one Notification row per user (unique id each),
-- so grouping by n.id rendered one history row per recipient (audience always 1).
-- New inserts carry data->>'batchId'; legacy rows fall back to per-row grouping.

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
    coalesce(n.data->>'batchId', n.id),
    max(n.title),
    max(n."createdAt")::timestamptz,
    count(DISTINCT n."userId"),
    count(DISTINCT q.id) FILTER (WHERE q.status = 'sent'),
    (SELECT count(DISTINCT e.user_id) FROM notification_events e
      WHERE e.notification_id IN (
        SELECT n2.id FROM "Notification" n2
        WHERE n2.type = 'broadcast'
          AND coalesce(n2.data->>'batchId', n2.id) = coalesce(n.data->>'batchId', n.id)
      ) AND e.event_type = 'opened'),
    (SELECT count(DISTINCT e.user_id) FROM notification_events e
      WHERE e.notification_id IN (
        SELECT n2.id FROM "Notification" n2
        WHERE n2.type = 'broadcast'
          AND coalesce(n2.data->>'batchId', n2.id) = coalesce(n.data->>'batchId', n.id)
      ) AND e.event_type = 'clicked'),
    count(DISTINCT n."userId"),
    count(DISTINCT n."userId") FILTER (WHERE n."isRead")
  FROM "Notification" n
  LEFT JOIN push_delivery_queue q ON q.notification_id = n.id
  WHERE n.type = 'broadcast'
  GROUP BY coalesce(n.data->>'batchId', n.id)
  ORDER BY max(n."createdAt") DESC
  LIMIT greatest(least(coalesce(p_limit, 20), 100), 1);
$function$;

REVOKE EXECUTE ON FUNCTION public.get_notification_broadcast_stats(int) FROM anon, PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_notification_broadcast_stats(int) TO service_role;
