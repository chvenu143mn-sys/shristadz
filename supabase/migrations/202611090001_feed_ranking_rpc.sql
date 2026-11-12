-- 202611090001_feed_ranking_rpc.sql
-- Recommendation engine v1: get_feed_videos_ranked
--
-- Same security model and payload shape as get_feed_videos, but orders by a
-- weighted engagement score instead of pure recency:
--
--   score = 0.25 * viewsNorm
--         + 0.20 * commentsNorm
--         + 0.15 * savesNorm
--         + 0.10 * likesNorm
--         + 0.10 * productsNorm
--         + 0.20 * recency
--         + viewer boosts (only when authenticated): +0.05 liked, +0.05
--           saved, +0.05 following creator
--
-- Normalization (no analytics tables exist yet for watch time/completion/
-- repeats, so global engagement counts + recency stand in):
--   counts   -> x / (x + 100)            (soft-cap, 0..1)
--   recency  -> exp(-days/7)              (7-day half-life)
--
-- Pagination stays keyset: ORDER BY score DESC, createdAt DESC, id DESC.
-- The client passes the previous row's score as p_cursor_score (default NULL
-- = first page), so a higher-scoring but older video is never skipped.
--
-- Apply via Supabase SQL editor / supabase MCP. Hand-applied; NOT for
-- prisma db push. Rollback: drop this function (public.get_feed_videos is
-- untouched).
--
-- NOTE (applied 2026-11-09, verified live): cursor-score recompute uses the
-- row payload's isLiked/isSaved/creator.isFollowing booleans and compares
-- ProductLink.videoId as text (column is text). The earlier versions that
-- referenced the `u` alias or cast to uuid in the cursor subselect failed
-- with "operator does not exist: text = uuid" at runtime — do not reintroduce
-- those patterns.

CREATE OR REPLACE FUNCTION public.get_feed_videos_ranked(
  p_limit integer DEFAULT 10,
  p_cursor_ts timestamp with time zone DEFAULT NULL::timestamp with time zone,
  p_cursor_id text DEFAULT NULL::text,
  p_cursor_score numeric DEFAULT NULL::numeric,
  p_creator_id text DEFAULT NULL::text,
  p_category_slug text DEFAULT NULL::text,
  p_creator_ids text[] DEFAULT NULL::text[],
  p_viewer_id text DEFAULT NULL::text
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $function$
declare
  v_limit int := greatest(least(coalesce(p_limit, 10), 50), 1);
  v_actual_viewer_id text;
  v_videos jsonb;
begin
  begin
    v_actual_viewer_id := (select auth.uid())::text;
  exception when others then
    v_actual_viewer_id := null;
  end;

  select coalesce(jsonb_agg(jsonb_build_object(
    'id', v."id",
    'title', v."title",
    'description', v."description",
    'videoUrl', v."videoUrl",
    'thumbnailUrl', v."thumbnailUrl",
    'duration', v."duration",
    'contentType', v."contentType",
    'disclosure', v."disclosure",
    'viewCount', v."viewCount",
    'likeCount', coalesce(v."likeCount", 0),
    'commentCount', coalesce(v."commentCount", 0),
    'saveCount', coalesce(v."saveCount", 0),
    'isLiked', exists (
      select 1 from public."Like" l where l."videoId" = v."id" and l."userId" = v_actual_viewer_id
    ),
    'isSaved', exists (
      select 1 from public."Save" s where s."videoId" = v."id" and s."userId" = v_actual_viewer_id
    ),
    'createdAt', v."createdAt",
    'category', case when c."id" is null then null
      else jsonb_build_object('slug', c."slug", 'name', c."name") end,
    'creator', jsonb_build_object(
      'id', u."id",
      'username', u."username",
      'name', u."name",
      'image', u."image",
      'isVerified', u."isVerified",
      'followerCount', u."followerCount",
      'displayName', cp."displayName",
      'isFollowing', exists (
        select 1 from public."Follow" f
        where f."followerId" = v_actual_viewer_id and f."followingId" = u."id"
      )
    ),
    'products', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', p."id",
        'title', p."title",
        'url', p."url",
        'price', p."price",
        'mrp', p."mrp",
        'discountPercent', p."discountPercent",
        'couponCode', p."couponCode",
        'imageUrl', p."imageUrl",
        'realImageUrl', p."realImageUrl",
        'isAffiliate', p."isAffiliate",
        'storeName', p."storeName",
        'goodFor', p."goodFor",
        'skipIf', p."skipIf",
        'variant', p."variant",
        'quantity', p."quantity",
        'urlCheckedAt', p."urlCheckedAt"
      ) order by p."createdAt")
      from public."ProductLink" p where p."videoId" = v."id"
    ), '[]'::jsonb)
  ) order by (
    -- weighted engagement score
    0.25 * (coalesce(v."viewCount", 0)::numeric / (coalesce(v."viewCount", 0) + 100))
    + 0.20 * (coalesce(v."commentCount", 0)::numeric / (coalesce(v."commentCount", 0) + 100))
    + 0.15 * (coalesce(v."saveCount", 0)::numeric / (coalesce(v."saveCount", 0) + 100))
    + 0.10 * (coalesce(v."likeCount", 0)::numeric / (coalesce(v."likeCount", 0) + 100))
    + 0.10 * (coalesce((
        select count(*) from public."ProductLink" p where p."videoId" = v."id"
      ), 0)::numeric / (coalesce((
        select count(*) from public."ProductLink" p where p."videoId" = v."id"
      ), 0) + 100))
    + 0.20 * exp(-(extract(epoch from (now() - v."createdAt")) / 86400.0) / 7.0)
    + case when v_actual_viewer_id is null then 0
      else (
        (case when exists (
          select 1 from public."Like" l where l."videoId" = v."id" and l."userId" = v_actual_viewer_id
        ) then 0.05 else 0 end)
        + (case when exists (
          select 1 from public."Save" s where s."videoId" = v."id" and s."userId" = v_actual_viewer_id
        ) then 0.05 else 0 end)
        + (case when exists (
          select 1 from public."Follow" f
          where f."followerId" = v_actual_viewer_id and f."followingId" = u."id"
        ) then 0.05 else 0 end)
      ) end
  ) desc, v."createdAt" desc, v."id" desc), '[]'::jsonb)
  into v_videos
  from public."Video" v
  join public."User" u on u."id" = v."creatorId"
  left join public."CreatorProfile" cp on cp."userId" = u."id"
  left join public."Category" c on c."id" = v."categoryId"
  where v."status" = 'PUBLISHED'
    and v."deletedAt" is null
    and public.video_visibility_ok(v, v_actual_viewer_id)
    and (p_creator_id is null or u."id" = p_creator_id)
    and (p_category_slug is null or c."slug" = p_category_slug)
    and (p_creator_ids is null or u."id" in (
      select f."followingId" from public."Follow" f
      where f."followerId" = v_actual_viewer_id
      order by f."createdAt" desc
      limit 1000
    ))
    and (v_actual_viewer_id is null or not exists (
      select 1 from public."Block" b
      where (b."blockerId" = v_actual_viewer_id and b."blockedId" = u."id")
         or (b."blockerId" = u."id" and b."blockedId" = v_actual_viewer_id)
    ))
    and (
      p_cursor_score is null
      or (
        -- keyset on (score desc, createdAt desc, id desc)
        (0.25 * (coalesce(v."viewCount", 0)::numeric / (coalesce(v."viewCount", 0) + 100))
          + 0.20 * (coalesce(v."commentCount", 0)::numeric / (coalesce(v."commentCount", 0) + 100))
          + 0.15 * (coalesce(v."saveCount", 0)::numeric / (coalesce(v."saveCount", 0) + 100))
          + 0.10 * (coalesce(v."likeCount", 0)::numeric / (coalesce(v."likeCount", 0) + 100))
          + 0.10 * (coalesce((
              select count(*) from public."ProductLink" p where p."videoId" = v."id"
            ), 0)::numeric / (coalesce((
              select count(*) from public."ProductLink" p where p."videoId" = v."id"
            ), 0) + 100))
          + 0.20 * exp(-(extract(epoch from (now() - v."createdAt")) / 86400.0) / 7.0)
          + case when v_actual_viewer_id is null then 0
            else (
              (case when exists (
                select 1 from public."Like" l where l."videoId" = v."id" and l."userId" = v_actual_viewer_id
              ) then 0.05 else 0 end)
              + (case when exists (
                select 1 from public."Save" s where s."videoId" = v."id" and s."userId" = v_actual_viewer_id
              ) then 0.05 else 0 end)
              + (case when exists (
                select 1 from public."Follow" f
                where f."followerId" = v_actual_viewer_id and f."followingId" = u."id"
              ) then 0.05 else 0 end)
            ) end
        ) < p_cursor_score
        or (
          (0.25 * (coalesce(v."viewCount", 0)::numeric / (coalesce(v."viewCount", 0) + 100))
            + 0.20 * (coalesce(v."commentCount", 0)::numeric / (coalesce(v."commentCount", 0) + 100))
            + 0.15 * (coalesce(v."saveCount", 0)::numeric / (coalesce(v."saveCount", 0) + 100))
            + 0.10 * (coalesce(v."likeCount", 0)::numeric / (coalesce(v."likeCount", 0) + 100))
            + 0.10 * (coalesce((
                select count(*) from public."ProductLink" p where p."videoId" = v."id"
              ), 0)::numeric / (coalesce((
                select count(*) from public."ProductLink" p where p."videoId" = v."id"
              ), 0) + 100))
            + 0.20 * exp(-(extract(epoch from (now() - v."createdAt")) / 86400.0) / 7.0)
            + case when v_actual_viewer_id is null then 0
              else (
                (case when exists (
                  select 1 from public."Like" l where l."videoId" = v."id" and l."userId" = v_actual_viewer_id
                ) then 0.05 else 0 end)
                + (case when exists (
                  select 1 from public."Save" s where s."videoId" = v."id" and s."userId" = v_actual_viewer_id
                ) then 0.05 else 0 end)
                + (case when exists (
                  select 1 from public."Follow" f
                  where f."followerId" = v_actual_viewer_id and f."followingId" = u."id"
                ) then 0.05 else 0 end)
              ) end
          ) = p_cursor_score
          and p_cursor_ts is not null
          and (
            v."createdAt" < p_cursor_ts
            or (v."createdAt" = p_cursor_ts and p_cursor_id is not null and v."id" < p_cursor_id)
          )
        )
      )
    )
  limit v_limit + 1;

  return jsonb_build_object(
    'videos', (select jsonb_agg(j) from jsonb_array_elements(v_videos) j limit v_limit),
    'nextCursor', case when jsonb_array_length(v_videos) > v_limit
      then (
        select concat(j->>'createdAt', '|', j->>'id', '|', (
          -- recompute the score for the last cursor row
          0.25 * ((coalesce((j->>'viewCount')::numeric, 0)) / (coalesce((j->>'viewCount')::numeric, 0) + 100))
          + 0.20 * ((coalesce((j->>'commentCount')::numeric, 0)) / (coalesce((j->>'commentCount')::numeric, 0) + 100))
          + 0.15 * ((coalesce((j->>'saveCount')::numeric, 0)) / (coalesce((j->>'saveCount')::numeric, 0) + 100))
          + 0.10 * ((coalesce((j->>'likeCount')::numeric, 0)) / (coalesce((j->>'likeCount')::numeric, 0) + 100))
          + 0.10 * ((coalesce((select count(*) from public."ProductLink" p where p."videoId" = (j->>'id')), 0)::numeric) / (coalesce((select count(*) from public."ProductLink" p where p."videoId" = (j->>'id')), 0) + 100))
          + 0.20 * exp(-(extract(epoch from (now() - (j->>'createdAt')::timestamptz)) / 86400.0) / 7.0)
          + case when v_actual_viewer_id is null then 0
            else (
              (case when ((j->>'isLiked')::boolean) then 0.05 else 0 end)
              + (case when ((j->>'isSaved')::boolean) then 0.05 else 0 end)
              + (case when ((j #>> '{creator,isFollowing}')::boolean) then 0.05 else 0 end)
            ) end
        )::text)
        from jsonb_array_elements(v_videos) j
        order by (j->>'createdAt') desc, (j->>'id') desc
        limit 1 offset v_limit - 1
      )
      else null end,
    'viewerId', v_actual_viewer_id
  );
end;
$function$;

revoke all on function public.get_feed_videos_ranked from public;
grant execute on function public.get_feed_videos_ranked to anon, authenticated, service_role;
