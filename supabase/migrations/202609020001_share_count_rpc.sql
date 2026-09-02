-- Share counting: Video.shareCount was display-only dead state — no code path
-- ever incremented it. This RPC makes share counts real with per-user-per-video
-- per-24h dedupe: the first share by a user in a day bumps the count and writes
-- a dedupe marker row into interaction_events (event_type='share'); repeated
-- clicks in the same window are ignored. Anonymous users are ignored (no uid).
--
-- Apply via Supabase SQL editor / supabase MCP. NOT safe for `prisma db push`.

CREATE OR REPLACE FUNCTION public.increment_share_count(p_video_id text)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
  v_uid text := auth.uid()::text;
  v_video_exists boolean;
  v_share_count int;
BEGIN
  IF v_uid IS NULL THEN
    RETURN jsonb_build_object('ok', true, 'counted', false, 'reason', 'anonymous');
  END IF;

  SELECT EXISTS (SELECT 1 FROM public."Video" WHERE "id" = p_video_id) INTO v_video_exists;
  IF NOT v_video_exists THEN
    RETURN jsonb_build_object('ok', false, 'counted', false, 'reason', 'not_found');
  END IF;

  IF EXISTS (
    SELECT 1 FROM public.interaction_events
    WHERE viewer_id = v_uid
      AND video_id = p_video_id
      AND event_type = 'share'
      AND created_at > now() - interval '24 hours'
  ) THEN
    SELECT coalesce("shareCount", 0) INTO v_share_count
    FROM public."Video" WHERE "id" = p_video_id;
    RETURN jsonb_build_object('ok', true, 'counted', false, 'reason', 'already_counted', 'shareCount', v_share_count);
  END IF;

  UPDATE public."Video"
  SET "shareCount" = coalesce("shareCount", 0) + 1
  WHERE "id" = p_video_id
  RETURNING "shareCount" INTO v_share_count;

  INSERT INTO public.interaction_events (viewer_id, video_id, event_type)
  VALUES (v_uid, p_video_id, 'share');

  RETURN jsonb_build_object('ok', true, 'counted', true, 'shareCount', v_share_count);
END;
$function$;
