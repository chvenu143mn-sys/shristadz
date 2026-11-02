-- 202609060002 — private-profile gate for profile RPCs (+ by-username file backfill)
--
-- Finding (LOW, code-verified): get_user_profile returned bio/counts/social
-- links for ANY user id with no private-account gate, while the Privacy UI
-- promises "Only followers can see your profile and videos". get_feed_videos
-- already hides private-account videos via video_visibility_ok(); this closes
-- the profile-metadata side of the same promise.
--
-- Also backfills get_user_profile_by_username into a migration file: it exists
-- in the live DB but was never saved under supabase/migrations.
--
-- No schema changes, no grant changes (both stay SECURITY DEFINER with default
-- PUBLIC execute so logged-out profile pages keep working; anon viewers simply
-- hit the gate). Gated response keeps id/username/name/image/isVerified/
-- isPrivateAccount/isFollowing so existing mappers never see null rows.

-- ---------------------------------------------------------------------------
-- 1. get_user_profile: gate private accounts (owner + followers bypass)
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.get_user_profile(p_user_id text)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
  v_uid text := auth.uid()::text;
  v_user record;
  v_is_owner boolean := false;
  v_is_following boolean := false;
  v_creator jsonb;
  v_brand jsonb;
BEGIN
  SELECT u."id" AS id, u."username" AS username, u."name" AS name, u."bio" AS bio,
         u."image" AS image, u."isVerified" AS "isVerified",
         u."isPrivateAccount" AS "isPrivateAccount",
         u."videoVisibility" AS "videoVisibility",
         u."showLikedVideos" AS "showLikedVideos",
         (SELECT count(*) FROM public."Video" v WHERE v."creatorId" = u."id" AND v."status" = 'PUBLISHED' AND v."deletedAt" IS NULL) AS video_count,
         (SELECT count(*) FROM public."Follow" f WHERE f."followingId" = u."id") AS follower_count,
         (SELECT count(*) FROM public."Follow" f WHERE f."followerId" = u."id") AS following_count,
         cp."displayName" AS cp_display, cp."tagline" AS cp_tagline,
         cp."categoryId" AS cp_category, cp."socialLinks" AS cp_social,
         bp."brandName" AS bp_name, bp."description" AS bp_desc,
         bp."logo" AS bp_logo, bp."website" AS bp_website, bp."categoryId" AS bp_category, bp."isBrandVerified" AS bp_verified
  INTO v_user
  FROM public."User" u
  LEFT JOIN public."CreatorProfile" cp ON cp."userId" = u."id"
  LEFT JOIN public."BrandProfile" bp ON bp."userId" = u."id"
  WHERE u."id" = p_user_id;

  IF NOT FOUND THEN
    RETURN NULL;
  END IF;

  v_is_owner := (v_uid IS NOT NULL AND v_uid = p_user_id);

  IF NOT v_is_owner THEN
    SELECT EXISTS (SELECT 1 FROM public."Follow" WHERE "followerId" = v_uid AND "followingId" = p_user_id)
      INTO v_is_following;
  END IF;

  -- Private-account gate: strangers (incl. logged-out viewers) get identity
  -- only — no bio, counts, creator/brand profiles, or visibility prefs.
  IF coalesce(v_user."isPrivateAccount", false) AND NOT v_is_owner AND NOT v_is_following THEN
    RETURN jsonb_build_object(
      'id', v_user.id,
      'username', v_user.username,
      'name', v_user.name,
      'image', v_user.image,
      'isVerified', v_user."isVerified",
      'isPrivateAccount', true,
      'isFollowing', false
    );
  END IF;

  IF v_user.cp_display IS NOT NULL THEN
    v_creator := jsonb_build_object('displayName', v_user.cp_display, 'tagline', v_user.cp_tagline, 'categoryId', v_user.cp_category, 'socialLinks', v_user.cp_social);
  ELSE
    v_creator := NULL;
  END IF;

  IF v_user.bp_name IS NOT NULL THEN
    v_brand := jsonb_build_object('brandName', v_user.bp_name, 'description', v_user.bp_desc, 'logo', v_user.bp_logo, 'website', v_user.bp_website, 'categoryId', v_user.bp_category, 'isBrandVerified', v_user.bp_verified);
  ELSE
    v_brand := NULL;
  END IF;

  RETURN jsonb_build_object(
    'id', v_user.id,
    'username', v_user.username,
    'name', v_user.name,
    'bio', v_user.bio,
    'image', v_user.image,
    'isVerified', v_user."isVerified",
    'videoCount', v_user.video_count,
    'followerCount', v_user.follower_count,
    'followingCount', v_user.following_count,
    'isFollowing', v_is_following,
    'isPrivateAccount', v_user."isPrivateAccount",
    'videoVisibility', v_user."videoVisibility",
    'showLikedVideos', coalesce(v_user."showLikedVideos", false) OR v_is_owner,
    'creatorProfile', v_creator,
    'brandProfile', v_brand
  );
END;
$function$;

-- ---------------------------------------------------------------------------
-- 2. get_user_profile_by_username: file backfill + same private gate
-- (Body mirrors the live-DB version, plus isPrivateAccount + the gate.)
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.get_user_profile_by_username(p_username text)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
  v_uid text := auth.uid()::text;
  v_user record;
  v_is_owner boolean := false;
  v_is_following boolean := false;
  v_creator jsonb;
  v_brand jsonb;
BEGIN
  SELECT u."id" AS id, u."username" AS username, u."name" AS name, u."bio" AS bio,
         u."image" AS image, u."isVerified" AS "isVerified",
         u."isPrivateAccount" AS "isPrivateAccount",
         (SELECT count(*) FROM public."Video" v WHERE v."creatorId" = u."id") AS video_count,
         (SELECT count(*) FROM public."Follow" f WHERE f."followingId" = u."id") AS follower_count,
         (SELECT count(*) FROM public."Follow" f WHERE f."followerId" = u."id") AS following_count,
         cp."displayName" AS cp_display, cp."tagline" AS cp_tagline,
         cp."categoryId" AS cp_category, cp."socialLinks" AS cp_social,
         bp."brandName" AS bp_name, bp."description" AS bp_desc,
         bp."logo" AS bp_logo, bp."website" AS bp_website, bp."categoryId" AS bp_category, bp."isBrandVerified" AS bp_verified
  INTO v_user
  FROM public."User" u
  LEFT JOIN public."CreatorProfile" cp ON cp."userId" = u."id"
  LEFT JOIN public."BrandProfile" bp ON bp."userId" = u."id"
  WHERE lower(u."username") = lower(p_username);

  IF NOT FOUND THEN
    RETURN NULL;
  END IF;

  v_is_owner := (v_uid IS NOT NULL AND v_uid = v_user.id);

  IF NOT v_is_owner THEN
    SELECT EXISTS (SELECT 1 FROM public."Follow" WHERE "followerId" = v_uid AND "followingId" = v_user.id)
      INTO v_is_following;
  END IF;

  -- Private-account gate: strangers (incl. logged-out viewers) get identity
  -- only — no bio, counts, or creator/brand profiles.
  IF coalesce(v_user."isPrivateAccount", false) AND NOT v_is_owner AND NOT v_is_following THEN
    RETURN jsonb_build_object(
      'id', v_user.id,
      'username', v_user.username,
      'name', v_user.name,
      'image', v_user.image,
      'isVerified', v_user."isVerified",
      'isPrivateAccount', true,
      'isFollowing', false
    );
  END IF;

  IF v_user.cp_display IS NOT NULL THEN
    v_creator := jsonb_build_object('displayName', v_user.cp_display, 'tagline', v_user.cp_tagline, 'categoryId', v_user.cp_category, 'socialLinks', v_user.cp_social);
  ELSE
    v_creator := NULL;
  END IF;

  IF v_user.bp_name IS NOT NULL THEN
    v_brand := jsonb_build_object('brandName', v_user.bp_name, 'description', v_user.bp_desc, 'logo', v_user.bp_logo, 'website', v_user.bp_website, 'categoryId', v_user.bp_category, 'isBrandVerified', v_user.bp_verified);
  ELSE
    v_brand := NULL;
  END IF;

  RETURN jsonb_build_object(
    'id', v_user.id,
    'username', v_user.username,
    'name', v_user.name,
    'bio', v_user.bio,
    'image', v_user.image,
    'isVerified', v_user."isVerified",
    'videoCount', v_user.video_count,
    'followerCount', v_user.follower_count,
    'followingCount', v_user.following_count,
    'isFollowing', v_is_following,
    'isPrivateAccount', v_user."isPrivateAccount",
    'creatorProfile', v_creator,
    'brandProfile', v_brand
  );
END;
$function$;
