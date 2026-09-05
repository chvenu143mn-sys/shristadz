-- 20260905101508_h334_sitemap_privacy.sql
-- H3-34: get_sitemap_data leaked non-public content to crawlers — videos were
-- filtered only on audience='everyone' (ignoring account-level videoVisibility
-- and private accounts) and creators/brands had no privacy filter at all.
-- Fix: videos must pass video_visibility_ok(v, NULL) (anonymous-viewer
-- semantics — drops followers-only, only_me-gated and private-account videos
-- while keeping the existing audience='everyone' fast-path predicate), and
-- creator/brand rows exclude private accounts (isPrivateAccount). Shape
-- unchanged.
-- Body based on 20260831060000 get_sitemap_data.
-- Apply via Supabase SQL editor / supabase MCP. NOT safe for prisma db push.
-- Rollback: re-apply 20260831060000 get_sitemap_data.

create or replace function public.get_sitemap_data()
returns jsonb
language plpgsql
security definer
set search_path to 'public', 'pg_temp'
as $function$
DECLARE
  v_result jsonb;
BEGIN
  SELECT jsonb_build_object(
    'videos', COALESCE((SELECT jsonb_agg(jsonb_build_object('id', v."id", 'updatedAt', v."updatedAt"))
      FROM public."Video" v
      WHERE v."status" = 'PUBLISHED'
        AND v."deletedAt" IS NULL
        AND coalesce(v."audience", 'everyone') = 'everyone'
        AND public.video_visibility_ok(v, NULL)), '[]'::jsonb),
    'creators', COALESCE((SELECT jsonb_agg(jsonb_build_object('username', u."username", 'updatedAt', u."updatedAt"))
      FROM public."User" u
      WHERE coalesce(u."isPrivateAccount", false) = false
        AND EXISTS (SELECT 1 FROM public."CreatorProfile" cp WHERE cp."userId" = u."id")), '[]'::jsonb),
    'brands', COALESCE((SELECT jsonb_agg(jsonb_build_object('id', u."id", 'updatedAt', u."updatedAt"))
      FROM public."User" u
      WHERE coalesce(u."isPrivateAccount", false) = false
        AND EXISTS (SELECT 1 FROM public."BrandProfile" bp WHERE bp."userId" = u."id")), '[]'::jsonb),
    'categories', COALESCE((SELECT jsonb_agg(jsonb_build_object('id', c."id", 'createdAt', c."createdAt"))
      FROM public."Category" c), '[]'::jsonb)
  ) INTO v_result;

  RETURN v_result;
END;
$function$;

revoke all on function public.get_sitemap_data() from public;
grant execute on function public.get_sitemap_data() to anon, authenticated, service_role;
