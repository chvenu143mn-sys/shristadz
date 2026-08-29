-- BUG-7 fix (2/2): engagement counters were DOUBLE-counted. The toggle RPCs
-- manually updated Video/User counter columns while the trg_sync_* triggers
-- on Like/Save/Comment/Follow updated the same columns — every active
-- engagement over-counted by 1 in the live UI (1 save showed as "2").
-- Triggers are now the single source of truth: RPCs do DML + notifications
-- only; all sync trigger functions are SECURITY DEFINER so they can
-- maintain denormalized counters regardless of the acting user.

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
    RETURN jsonb_build_object('saved', false);
  END IF;

  INSERT INTO public."Save" ("id","userId","videoId","createdAt")
  VALUES (gen_random_uuid()::text, v_uid, p_video_id, now())
  ON CONFLICT ("userId","videoId") DO NOTHING;

  RETURN jsonb_build_object('saved', true);
END;
$function$;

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
      INSERT INTO public."Notification" ("id","userId","type","title","body","isRead","createdAt")
      VALUES (gen_random_uuid()::text, v_creator_id, 'LIKE', coalesce(v_actor_name, 'Someone') || ' liked your video', coalesce(v_actor_name, 'Someone'), false, now());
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
    INSERT INTO public."Notification" ("id","userId","type","title","body","isRead","createdAt")
    VALUES (gen_random_uuid()::text, v_video_row."creatorId", 'COMMENT', coalesce(v_actor_name, 'Someone') || ' commented on your video', btrim(p_text), false, now());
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
    SELECT coalesce(nullif(u."name", ''), u."username") INTO v_actor_name
    FROM public."User" u WHERE u."id" = v_uid;
    INSERT INTO public."Notification" ("id","userId","type","title","body","isRead","createdAt")
    VALUES (gen_random_uuid()::text, p_target_user_id, 'FOLLOW', coalesce(v_actor_name, 'Someone') || ' started following you', coalesce(v_actor_name, 'Someone'), false, now());

    RETURN jsonb_build_object('following', true);
  END IF;

  RETURN jsonb_build_object('following', true);
END;
$function$;

CREATE OR REPLACE FUNCTION public.sync_save_count()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $function$
BEGIN
  IF (TG_OP = 'INSERT') THEN
    UPDATE public."Video" SET "saveCount" = coalesce("saveCount",0) + 1
    WHERE "id" = NEW."videoId";
  ELSIF (TG_OP = 'DELETE') THEN
    UPDATE public."Video" SET "saveCount" = greatest(coalesce("saveCount",0) - 1, 0)
    WHERE "id" = OLD."videoId";
  END IF;
  RETURN NULL;
END;
$function$;

CREATE OR REPLACE FUNCTION public.sync_comment_count()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $function$
BEGIN
  IF (TG_OP = 'INSERT') THEN
    UPDATE public."Video" SET "commentCount" = coalesce("commentCount",0) + 1
    WHERE "id" = NEW."videoId";
  ELSIF (TG_OP = 'DELETE') THEN
    UPDATE public."Video" SET "commentCount" = greatest(coalesce("commentCount",0) - 1, 0)
    WHERE "id" = OLD."videoId";
  END IF;
  RETURN NULL;
END;
$function$;

CREATE OR REPLACE FUNCTION public.sync_follow_counts()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $function$
BEGIN
  IF (TG_OP = 'INSERT') THEN
    UPDATE public."User" SET "followerCount" = coalesce("followerCount",0) + 1
    WHERE "id" = NEW."followingId";
    UPDATE public."User" SET "followingCount" = coalesce("followingCount",0) + 1
    WHERE "id" = NEW."followerId";
  ELSIF (TG_OP = 'DELETE') THEN
    UPDATE public."User" SET "followerCount" = greatest(coalesce("followerCount",0) - 1, 0)
    WHERE "id" = OLD."followingId";
    UPDATE public."User" SET "followingCount" = greatest(coalesce("followingCount",0) - 1, 0)
    WHERE "id" = OLD."followerId";
  END IF;
  RETURN NULL;
END;
$function$;
