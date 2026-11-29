revoke insert, delete, references, trigger, truncate on table public."User" from anon, authenticated;
drop policy if exists users_insert_own on public."User";

revoke insert, delete, references, trigger, truncate on table public."Video" from anon, authenticated;
drop policy if exists videos_insert on public."Video";

revoke insert, delete, references, trigger, truncate on table public."CreatorProfile" from anon, authenticated;
drop policy if exists creator_profiles_insert_own on public."CreatorProfile";

revoke insert, delete, references, trigger, truncate on table public."BrandProfile" from anon, authenticated;
grant insert (id, "userId", "brandName", "categoryId", website, description, "updatedAt")
  on table public."BrandProfile" to authenticated;

revoke insert on table public."Report" from anon, authenticated;
grant insert (id, "reporterId", reason, description, "videoId", "productId", "commentId", "profileId", "creatorId", "messageId")
  on table public."Report" to authenticated;

revoke insert on table public."Deal" from anon, authenticated;
grant insert ("brandId", "createdBy", status, title, description, url, "imageUrl", mrp, "salePrice", "couponCode", "startsAt", "endsAt", "categoryId", "videoId")
  on table public."Deal" to authenticated;

grant execute on function public.get_followers(text, integer, timestamptz) to anon;
grant execute on function public.get_following(text, integer, timestamptz) to anon;
