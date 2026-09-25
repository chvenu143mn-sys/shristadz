-- Backfills the account-data export.
--
-- /api/me/export calls get_user_products(p_user_id) and does
-- `productsRes.data ?? []`, so when the RPC is missing PostgREST answers 404,
-- the code swallows it, and every export silently omits the user's products.
--
-- Product rows are owned indirectly: ProductLink.videoId -> Video.creatorId.
-- The normalised Product catalog is not populated in Phase 1 (0 rows), so the
-- export is built from ProductLink rows on the caller's own non-deleted videos.

create or replace function public.get_user_products(p_user_id text)
returns jsonb
language plpgsql
security definer
set search_path to 'public', 'extensions', 'pg_temp'
as $function$
begin
  -- Self-only read: the export passes the session's own id, so a caller cannot
  -- ask for someone else's data. service_role bypasses for admin-side exports.
  if coalesce(auth.role(), '') <> 'service_role'
     and auth.uid()::text is distinct from p_user_id then
    return '[]'::jsonb;
  end if;

  -- coalesce around the aggregate: jsonb_agg over zero rows is NULL, and the
  -- caller does `?? []` but the contract should be an array either way.
  return coalesce(
    (
      select jsonb_agg(
        jsonb_build_object(
          'id', p."id",
          'videoId', p."videoId",
          'videoTitle', v."title",
          'videoStatus', v."status",
          'title', p."title",
          'url', p."url",
          'price', p."price",
          'mrp', p."mrp",
          'discountPercent', p."discountPercent",
          'storeName', p."storeName",
          'imageUrl', p."imageUrl",
          'realImageUrl', p."realImageUrl",
          'isAffiliate', p."isAffiliate",
          'couponCode', p."couponCode",
          'couponLabel', p."couponLabel",
          'clickCount', p."clickCount",
          'description', p."description",
          'createdAt', p."createdAt"
        )
        order by p."createdAt" desc
      )
      from public."ProductLink" p
      join public."Video" v on v."id" = p."videoId"
      where v."creatorId" = p_user_id
        and v."deletedAt" is null
    ),
    '[]'::jsonb
  );
end;
$function$;

revoke all on function public.get_user_products(text) from public;
grant execute on function public.get_user_products(text) to authenticated, service_role;
