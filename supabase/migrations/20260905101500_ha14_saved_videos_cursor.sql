-- 20260905101500_ha14_saved_videos_cursor.sql
-- H-A14: get_saved_videos cursor-domain bug — the page filter ran on the SAVE
-- row's createdAt (s."createdAt" < p_cursor) but each item carried the VIDEO's
-- createdAt and nextCursor was emitted from that video timestamp, so pages
-- skipped/duplicated rows whenever save time != video publish time.
-- Fix: emit the SAVE row's createdAt as `savedAt` on every item and derive
-- nextCursor from `savedAt`, so filter + emit share one domain (Save.createdAt).
-- Output shape is additive only (items gain one key); signature unchanged.
-- Also: deterministic tiebreak on Save ("videoId") and an ordinality-ordered
-- page trim so the LIMIT slice follows the ORDER BY.
-- Based on 20260831060000_agent2_visibility_rpc_hardening.sql get_saved_videos.
-- Apply via Supabase SQL editor / supabase MCP. NOT safe for prisma db push.
-- Rollback: re-apply 20260831060000 get_saved_videos.

create or replace function public.get_saved_videos(
  p_user_id text,
  p_limit integer default 50,
  p_cursor timestamp with time zone default null
)
returns jsonb
language plpgsql
security definer
set search_path to 'public', 'pg_temp'
as $function$
DECLARE
  v_limit int := greatest(least(coalesce(p_limit, 50), 100), 1);
  v_viewer_id text;
  v_result jsonb;
BEGIN
  IF auth.uid()::text IS DISTINCT FROM p_user_id THEN
    RETURN jsonb_build_object('items', '[]'::jsonb, 'nextCursor', NULL);
  END IF;

  begin
    v_viewer_id := auth.uid()::text;
  exception when others then
    v_viewer_id := null;
  end;

  SELECT COALESCE(jsonb_agg(jsonb_build_object(
    'id', v."id", 'title', v."title", 'description', v."description",
    'videoUrl', v."videoUrl", 'thumbnailUrl', v."thumbnailUrl",
    'duration', v."duration", 'contentType', v."contentType",
    'viewCount', v."viewCount", 'likeCount', v."likeCount",
    'commentCount', v."commentCount", 'shareCount', v."shareCount",
    'saveCount', v."saveCount", 'createdAt', v."createdAt",
    'savedAt', s."createdAt",
    'category', CASE WHEN c."id" IS NULL THEN NULL
      ELSE jsonb_build_object('id', c."id", 'name', c."name", 'slug', c."slug") END,
    'creator', jsonb_build_object(
      'id', u."id", 'username', u."username", 'name', u."name",
      'image', u."image", 'isVerified', u."isVerified",
      'followerCount', u."followerCount", 'followingCount', u."followingCount",
      'creatorProfile', CASE WHEN cp."userId" IS NULL THEN NULL
        ELSE jsonb_build_object('displayName', cp."displayName", 'tagline', cp."tagline",
          'categoryId', cp."categoryId", 'socialLinks', cp."socialLinks") END),
    'products', COALESCE((
      SELECT jsonb_agg(jsonb_build_object(
        'id', p."id", 'title', p."title", 'url', p."url",
        'price', p."price", 'imageUrl', p."imageUrl", 'isAffiliate', p."isAffiliate"))
      FROM public."ProductLink" p WHERE p."videoId" = v."id"), '[]'::jsonb)
  ) ORDER BY s."createdAt" DESC, s."videoId" DESC), '[]'::jsonb) INTO v_result
  FROM public."Save" s
  JOIN public."Video" v ON v."id" = s."videoId" AND v."status" = 'PUBLISHED'
  LEFT JOIN public."Category" c ON c."id" = v."categoryId"
  LEFT JOIN public."User" u ON u."id" = v."creatorId"
  LEFT JOIN public."CreatorProfile" cp ON cp."userId" = u."id"
  WHERE s."userId" = p_user_id
    AND v."deletedAt" IS NULL
    AND public.video_visibility_ok(v, v_viewer_id)
    AND (p_cursor IS NULL OR s."createdAt" < p_cursor)
  LIMIT v_limit + 1;

  IF jsonb_array_length(v_result) > v_limit THEN
    v_result := jsonb_build_object(
      'items', (SELECT jsonb_agg(elem ORDER BY ord)
                  FROM jsonb_array_elements(v_result) WITH ORDINALITY AS t(elem, ord)
                 WHERE ord <= v_limit),
      'nextCursor', v_result#>>'{' || (v_limit::text) || ',savedAt}'
    );
  ELSE
    v_result := jsonb_build_object('items', v_result, 'nextCursor', NULL);
  END IF;

  RETURN v_result;
END;
$function$;

revoke all on function public.get_saved_videos(text, integer, timestamp with time zone) from public;
grant execute on function public.get_saved_videos(text, integer, timestamp with time zone) to anon, authenticated, service_role;
