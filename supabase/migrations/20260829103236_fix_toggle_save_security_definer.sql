-- BUG-7 fix (1/2): toggle_save still ran with invoker rights, so its
-- Video.saveCount UPDATEs were silently dropped by RLS when saving
-- another creator's video. Made SECURITY DEFINER with visibility check.
-- (Superseded by 20260829125956_fix_counter_single_source_of_truth.)

CREATE OR REPLACE FUNCTION public.toggle_save(p_video_id text)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
  v_uid text := auth.uid()::text;
  v_deleted boolean;
  v_video_row public."Video";
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Unauthorized';
  END IF;

  SELECT * INTO v_video_row FROM public."Video" WHERE "id" = p_video_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Video not found';
  END IF;
  IF NOT public.video_visibility_ok(v_video_row, v_uid) THEN
    RAISE EXCEPTION 'Video not found';
  END IF;

  DELETE FROM public."Save"
  WHERE "userId" = v_uid AND "videoId" = p_video_id
  RETURNING TRUE INTO v_deleted;

  IF v_deleted THEN
    UPDATE public."Video" SET "saveCount" = greatest(coalesce("saveCount",0) - 1, 0)
    WHERE "id" = p_video_id;
    RETURN jsonb_build_object('saved', false);
  END IF;

  INSERT INTO public."Save" ("id","userId","videoId","createdAt")
  VALUES (gen_random_uuid()::text, v_uid, p_video_id, now())
  ON CONFLICT ("userId","videoId") DO NOTHING;

  IF FOUND THEN
    UPDATE public."Video" SET "saveCount" = coalesce("saveCount",0) + 1
    WHERE "id" = p_video_id;
    RETURN jsonb_build_object('saved', true);
  END IF;

  RETURN jsonb_build_object('saved', true);
END;
$function$;
