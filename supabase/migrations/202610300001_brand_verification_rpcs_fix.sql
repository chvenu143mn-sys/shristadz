-- 202610300001_brand_verification_rpcs_fix.sql
--
-- Forward-only fix for the brand-verification RPC bug.
--
-- The already-applied migrations 202608200004, 202609060002, 202610020001
-- and 20261005_deals_sql_hardening were edited in the working tree to use
-- BrandProfile.isBrandVerified instead of User.isVerified — but those are
-- already-deployed migrations whose edits do NOT propagate to the live DB.
--
-- The live get_deals still returns u."isVerified" (the PERSONAL verification
-- flag on User) as brand_verified, and get_user_profile /
-- get_user_profile_by_username still return a brandProfile JSON with no
-- isBrandVerified key.
--
-- This migration drops and recreates those three functions with the correct
-- bodies, matching what the edited migration files already specify.
--
-- Prerequisites: BrandProfile.isBrandVerified must exist. If the 202610290002
-- migration has already run, the column is present; if not, we add it here
-- (idempotent) so this fix stands on its own.

-- Ensure the column exists (idempotent — 202610290002 may or may not have run).
alter table public."BrandProfile"
 add column if not exists "isBrandVerified" boolean not null default false;

-- =====================================================================
-- 1. get_deals(): use coalesce(bp."isBrandVerified", false) instead of u."isVerified"
-- =====================================================================
create or replace function public.get_deals(
  p_category text default null,
  p_limit int default 24,
  p_offset int default 0,
  p_q text default null
)
returns table (
  id text, "brandId" text, title text, description text, url text,
  "imageUrl" text, "mrp" numeric, "salePrice" numeric,
  "discountPercent" numeric, "couponCode" text, "endsAt" timestamptz,
  "viewCount" integer, "tapCount" integer, "createdAt" timestamptz,
  brand_name text, brand_username text, brand_image text, brand_verified boolean
)
language sql
stable
security definer
set search_path to 'public', 'pg_temp'
as $$
  select d.id, d."brandId", d.title, d.description, d.url, d."imageUrl",
         d."mrp", d."salePrice", d."discountPercent", d."couponCode",
         d."endsAt", d."viewCount", d."tapCount", d."createdAt",
         u.name, u.username, u.image, coalesce(bp."isBrandVerified", false) as brand_verified
  from public."Deal" d
  left join public."BrandProfile" bp on bp."userId" = d."brandId"
  join public."User" u on u.id = d."brandId"
  where public.deal_in_window(d.status, d."startsAt", d."endsAt")
    and (p_category is null or d."categoryId" = p_category)
    and (p_q is null
         or d.title ilike '%' || Replace(Replace(Replace(p_q, '\', '\\'), '%', '\%'), '_', '\_') || '%' escape '\')
  order by d."createdAt" desc
  limit least(greatest(coalesce(p_limit, 24), 1), 60)
  offset greatest(coalesce(p_offset, 0), 0);
$$;

-- =====================================================================
-- 2. get_user_profile(): include isBrandVerified in SELECT + brand JSON
--    (Matches working-tree state of 202609060002_private_profile_gate.sql)
-- =====================================================================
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

-- =====================================================================
-- 3. get_user_profile_by_username(): same fix (isBrandVerified in SELECT + JSON)
-- =====================================================================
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

-- Preserve the public execute grant on both functions.
grant execute on function public.get_user_profile(text) to public;
grant execute on function public.get_user_profile_by_username(text) to public;
