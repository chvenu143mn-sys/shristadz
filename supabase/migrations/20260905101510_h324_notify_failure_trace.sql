-- 20260905101510_h324_notify_failure_trace.sql
-- H3-24: the notification guards in toggle_like/add_comment/toggle_follow
-- swallowed failures silently (EXCEPTION WHEN OTHERS THEN NULL), making push
-- outages invisible. Fix: inside each EXCEPTION block, best-effort a
-- platform_events trace via PERFORM log_platform_event('engagement-notify',
-- 'warn', ...), itself guarded by a nested BEGIN/EXCEPTION so tracing can
-- never break the engagement write. Engagement logic otherwise verbatim.
-- Bodies based on 20260905100100_gf02_engagement_notification_guard.sql.
-- Apply via Supabase SQL editor / supabase MCP. NOT safe for prisma db push.
-- Rollback: re-apply 20260905100100 toggle_like/add_comment/toggle_follow.

CREATE OR REPLACE FUNCTION public.toggle_like(p_video_id text)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
  v_uid text := auth.uid()::text;
  v_video_row public."Video";
  v_deleted boolean;
  v_creator_id text;
  v_actor_name text;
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

  DELETE FROM public."Like"
  WHERE "userId" = v_uid AND "videoId" = p_video_id
  RETURNING TRUE INTO v_deleted;

  IF v_deleted THEN
    RETURN jsonb_build_object('liked', false);
  END IF;

  INSERT INTO public."Like" ("id","userId","videoId","createdAt")
  VALUES (gen_random_uuid()::text, v_uid, p_video_id, now())
  ON CONFLICT ("userId","videoId") DO NOTHING;

  IF FOUND THEN
    SELECT "creatorId" INTO v_creator_id FROM public."Video" WHERE "id" = p_video_id;
    IF v_creator_id IS NOT NULL AND v_creator_id <> v_uid THEN
      SELECT coalesce(nullif(u."name", ''), u."username") INTO v_actor_name
      FROM public."User" u WHERE u."id" = v_uid;
      BEGIN
        INSERT INTO public."Notification" ("id","userId","type","title","body","isRead","createdAt","data")
        VALUES (
          gen_random_uuid()::text, v_creator_id, 'LIKE',
          coalesce(v_actor_name, 'Someone') || ' liked your video',
          coalesce(v_actor_name, 'Someone'), false, now(),
          jsonb_build_object('videoId', p_video_id, 'actorId', v_uid, 'actorName', v_actor_name)
        );
      EXCEPTION WHEN OTHERS THEN
        BEGIN
          PERFORM public.log_platform_event('engagement-notify', 'warn',
            'toggle_like notify failed: ' || left(coalesce(sqlerrm, 'unknown'), 200),
            jsonb_build_object('videoId', p_video_id, 'actorId', v_uid));
        EXCEPTION WHEN OTHERS THEN
          NULL;
        END;
      END;
    END IF;

    RETURN jsonb_build_object('liked', true);
  END IF;

  RETURN jsonb_build_object('liked', true);
END;
$function$;

CREATE OR REPLACE FUNCTION public.add_comment(p_video_id text, p_text text)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
  v_uid text := auth.uid()::text;
  v_comment_id text := gen_random_uuid()::text;
  v_video_row public."Video";
  v_author record;
  v_actor_name text;
  v_user record;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Unauthorized';
  END IF;
  IF p_text IS NULL OR length(btrim(p_text)) = 0 THEN
    RAISE EXCEPTION 'Comment text required';
  END IF;

  SELECT * INTO v_video_row FROM public."Video" WHERE "id" = p_video_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Video not found';
  END IF;

  IF NOT public.video_visibility_ok(v_video_row, v_uid) THEN
    RAISE EXCEPTION 'Video not found';
  END IF;

  SELECT u.id, u."allowComments", u."isPrivateAccount"
    INTO v_author
    FROM public."User" u WHERE u.id = v_video_row."creatorId";

  IF FOUND THEN
    IF coalesce(v_author."allowComments", true) = false AND v_video_row."creatorId" <> v_uid THEN
      RAISE EXCEPTION 'Comments are turned off for this video';
    END IF;
    IF coalesce(v_author."isPrivateAccount", false) = true
       AND v_video_row."creatorId" <> v_uid
       AND NOT EXISTS (
         SELECT 1 FROM public."Follow" f
         WHERE f."followerId" = v_uid AND f."followingId" = v_video_row."creatorId"
       ) THEN
      RAISE EXCEPTION 'Comments are turned off for this video';
    END IF;
  END IF;

  INSERT INTO public."Comment" ("id","userId","videoId","text","createdAt")
  VALUES (v_comment_id, v_uid, p_video_id, btrim(p_text), now());

  IF v_video_row."creatorId" IS NOT NULL AND v_video_row."creatorId" <> v_uid THEN
    SELECT coalesce(nullif(u."name", ''), u."username") INTO v_actor_name FROM public."User" u WHERE u."id" = v_uid;
    BEGIN
      INSERT INTO public."Notification" ("id","userId","type","title","body","isRead","createdAt","data")
      VALUES (
        gen_random_uuid()::text, v_video_row."creatorId", 'COMMENT',
        coalesce(v_actor_name, 'Someone') || ' commented on your video',
        btrim(p_text), false, now(),
        jsonb_build_object('videoId', p_video_id, 'actorId', v_uid, 'actorName', v_actor_name)
      );
    EXCEPTION WHEN OTHERS THEN
      BEGIN
        PERFORM public.log_platform_event('engagement-notify', 'warn',
          'add_comment notify failed: ' || left(coalesce(sqlerrm, 'unknown'), 200),
          jsonb_build_object('videoId', p_video_id, 'actorId', v_uid));
      EXCEPTION WHEN OTHERS THEN
        NULL;
      END;
    END;
  END IF;

  SELECT u."id", u."username", u."name", u."image", u."isVerified"
    INTO v_user
    FROM public."User" u WHERE u."id" = v_uid;

  RETURN jsonb_build_object(
    'comment', jsonb_build_object(
      'id', v_comment_id,
      'text', btrim(p_text),
      'createdAt', now(),
      'user', jsonb_build_object(
        'id', v_user."id",
        'username', v_user."username",
        'name', v_user."name",
        'image', v_user."image",
        'isVerified', v_user."isVerified"
      )
    )
  );
END;
$function$;

CREATE OR REPLACE FUNCTION public.toggle_follow(p_target_user_id text)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
  v_uid text := auth.uid()::text;
  v_deleted boolean;
  v_actor_name text;
  v_actor_username text;
  v_target_username text;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Unauthorized';
  END IF;

  IF v_uid = p_target_user_id THEN
    RAISE EXCEPTION 'Cannot follow yourself';
  END IF;

  DELETE FROM public."Follow"
  WHERE "followerId" = v_uid AND "followingId" = p_target_user_id
  RETURNING TRUE INTO v_deleted;

  IF v_deleted THEN
    RETURN jsonb_build_object('following', false);
  END IF;

  INSERT INTO public."Follow" ("id","followerId","followingId","createdAt")
  VALUES (gen_random_uuid()::text, v_uid, p_target_user_id, now())
  ON CONFLICT ("followerId","followingId") DO NOTHING;

  IF FOUND THEN
    SELECT coalesce(nullif(u."name", ''), u."username"), u."username"
      INTO v_actor_name, v_actor_username
      FROM public."User" u WHERE u."id" = v_uid;
    SELECT username INTO v_target_username FROM public."User" WHERE "id" = p_target_user_id;
    BEGIN
      INSERT INTO public."Notification" ("id","userId","type","title","body","isRead","createdAt","data")
      VALUES (
        gen_random_uuid()::text, p_target_user_id, 'FOLLOW',
        coalesce(v_actor_name, 'Someone') || ' started following you',
        coalesce(v_actor_name, 'Someone'), false, now(),
        jsonb_build_object(
          'userId', p_target_user_id,
          'actorId', v_uid,
          'actorName', v_actor_name,
          'actorUsername', v_actor_username,
          'targetUsername', v_target_username
        )
      );
    EXCEPTION WHEN OTHERS THEN
      BEGIN
        PERFORM public.log_platform_event('engagement-notify', 'warn',
          'toggle_follow notify failed: ' || left(coalesce(sqlerrm, 'unknown'), 200),
          jsonb_build_object('targetUserId', p_target_user_id, 'actorId', v_uid));
      EXCEPTION WHEN OTHERS THEN
        NULL;
      END;
    END;

    RETURN jsonb_build_object('following', true);
  END IF;

  RETURN jsonb_build_object('following', true);
END;
$function$;

revoke all on function public.toggle_like(text) from public;
revoke all on function public.add_comment(text, text) from public;
revoke all on function public.toggle_follow(text) from public;
grant execute on function public.toggle_like(text) to authenticated, service_role;
grant execute on function public.add_comment(text, text) to authenticated, service_role;
grant execute on function public.toggle_follow(text) to authenticated, service_role;
