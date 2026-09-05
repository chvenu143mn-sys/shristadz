-- 20260905101518_notif_feed_limit_floor.sql
-- Red-team follow-up: get_notifications_feed computed
-- v_page_limit := least(coalesce(p_limit, 30), 50) with no lower bound, so a
-- direct RPC call with p_limit 0/negative produced degenerate pages. The app
-- clamps via clampLimit, but defense in depth: floor at 1 like get_feed_videos.
-- One-line change; body otherwise verbatim from 20260905100700.
-- Apply via Supabase SQL editor / supabase MCP. NOT safe for prisma db push.
-- Rollback: re-apply 20260905100700 get_notifications_feed.

CREATE OR REPLACE FUNCTION public.get_notifications_feed(
  p_cursor_ts text default null,
  p_cursor_id text default null,
  p_limit int default 30
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
  v_uid text := (select auth.uid())::text;
  v_rows jsonb;
  v_next_cursor text;
  v_fetched int;
  v_page_limit int := greatest(least(coalesce(p_limit, 30), 50), 1);
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Unauthorized';
  END IF;

  WITH page AS (
    SELECT n.id, n.type, n.title, n.body, n."isRead", n."createdAt", n.data
    FROM public."Notification" n
    WHERE n."userId" = v_uid
      AND (
        p_cursor_ts IS NULL
        OR (n."createdAt", n.id) < (p_cursor_ts::timestamptz, p_cursor_id)
      )
    ORDER BY n."createdAt" DESC, n.id DESC
    LIMIT v_page_limit + 1
  ),
  enriched AS (
    SELECT
      p.id,
      p.type,
      p.title,
      p.body,
      p."isRead" AS "isRead",
      to_char(p."createdAt" AT TIME ZONE 'utc', 'YYYY-MM-DD"T"HH24:MI:SS.MS') AS "createdAt",
      CASE WHEN p.data ? 'actorId' THEN jsonb_build_object(
        'id', p.data->>'actorId',
        'username', p.data->>'actorUsername',
        'name', p.data->>'actorName',
        'image', u.image,
        'isVerified', u."isVerified"
      ) ELSE NULL END AS actor,
      CASE WHEN p.data ? 'videoId' THEN jsonb_build_object(
        'id', p.data->>'videoId',
        'thumbnailUrl', coalesce(v."thumbnailUrl", '')
      ) ELSE NULL END AS video
    FROM page p
    LEFT JOIN public."User" u ON u.id = p.data->>'actorId'
    LEFT JOIN public."Video" v ON v.id = p.data->>'videoId'
    LIMIT v_page_limit
  )
  SELECT coalesce(jsonb_agg(row_to_json(e) ORDER BY e."createdAt" DESC), '[]'::jsonb)
  INTO v_rows
  FROM enriched e;

  SELECT count(*) INTO v_fetched FROM enriched;

  IF v_fetched = v_page_limit THEN
    SELECT (e->>'createdAt') || '|' || (e->>'id')
    INTO v_next_cursor
    FROM jsonb_array_elements(v_rows) e
    ORDER BY (e->>'createdAt') DESC, (e->>'id') DESC
    LIMIT 1;
    IF NOT EXISTS (
      SELECT 1 FROM public."Notification" n
      WHERE n."userId" = v_uid
        AND (
          to_char(n."createdAt" AT TIME ZONE 'utc', 'YYYY-MM-DD"T"HH24:MI:SS.MS'),
          n.id
        ) < ((split_part(v_next_cursor, '|', 1)), split_part(v_next_cursor, '|', 2))
    ) THEN
      v_next_cursor := NULL;
    END IF;
  END IF;

  RETURN jsonb_build_object('notifications', v_rows, 'nextCursor', v_next_cursor);
END;
$function$;

revoke all on function public.get_notifications_feed(text, text, int) from public;
grant execute on function public.get_notifications_feed(text, text, int) to authenticated, service_role;
