-- Notifications feed rebuild: the old activity page rendered title/body text
-- only — no actor avatars, no video thumbnails, no working follow-back.
-- get_notifications_feed returns ENRICHED rows (actor profile + video poster)
-- so the client can render Instagram/TikTok-style notification rows that
-- deep-link to the actual content and support real follow-back actions.
--
-- Apply via Supabase SQL editor / supabase MCP. NOT safe for `prisma db push`.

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
  v_uid text := auth.uid()::text;
  v_rows jsonb;
  v_next_cursor text;
  v_fetched int;
  v_page_limit int := least(coalesce(p_limit, 30), 50);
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
        'image', (SELECT u.image FROM public."User" u WHERE u.id = p.data->>'actorId'),
        'isVerified', (SELECT u."isVerified" FROM public."User" u WHERE u.id = p.data->>'actorId')
      ) ELSE NULL END AS actor,
      CASE WHEN p.data ? 'videoId' THEN jsonb_build_object(
        'id', p.data->>'videoId',
        'thumbnailUrl', (
          SELECT coalesce(v."thumbnailUrl", '')
          FROM public."Video" v WHERE v.id = p.data->>'videoId'
        )
      ) ELSE NULL END AS video
    FROM page p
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
    -- only emit a cursor if more rows actually exist beyond this page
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
