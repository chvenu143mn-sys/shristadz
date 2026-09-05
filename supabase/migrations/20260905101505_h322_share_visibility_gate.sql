-- 20260905101505_h322_share_visibility_gate.sql
-- H3-22: increment_share_count counted a share for ANY existing video id —
-- including drafts, REMOVED/soft-deleted rows, followers-only and private-account
-- videos the caller cannot even see — inflating shareCount on invisible content.
-- Fix: join the Video row and require status='PUBLISHED', deletedAt null, and
-- video_visibility_ok(v, uid); otherwise return counted:false (reason
-- 'not_visible'). Signature + 24h per-user dedupe logic unchanged.
-- Body based on 202609020001_share_count_rpc.sql.
-- Apply via Supabase SQL editor / supabase MCP. NOT safe for prisma db push.
-- Rollback: re-apply 202609020001 increment_share_count.

CREATE OR REPLACE FUNCTION public.increment_share_count(p_video_id text)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
  v_uid text := auth.uid()::text;
  v_video public."Video";
  v_share_count int;
BEGIN
  IF v_uid IS NULL THEN
    RETURN jsonb_build_object('ok', true, 'counted', false, 'reason', 'anonymous');
  END IF;

  SELECT * INTO v_video FROM public."Video" WHERE "id" = p_video_id;
  IF NOT FOUND THEN
    RETURN jsonb_build_object('ok', false, 'counted', false, 'reason', 'not_found');
  END IF;

  IF NOT (v_video."status" = 'PUBLISHED'
          AND v_video."deletedAt" IS NULL
          AND public.video_visibility_ok(v_video, v_uid)) THEN
    RETURN jsonb_build_object('ok', true, 'counted', false, 'reason', 'not_visible');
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
