-- 202609200006 — get_my_following_ids RPC
-- Replaces the direct .from("Follow").select("followingId") in
-- src/app/api/suggestions/route.ts. The route builds an exclude-list from
-- the viewer's Follow rows to pass to get_suggestions_data(p_exclude_ids).
-- A dedicated SECURITY DEFINER RPC returns exactly that set, keeping the
-- application layer free of direct table reads on Follow.

create or replace function public.get_my_following_ids()
returns jsonb
language sql
stable
security definer
set search_path to 'public', 'pg_temp'
as $function$
  select coalesce(jsonb_agg("followingId") filter (where "followingId" is not null), '[]'::jsonb)
  from public."Follow"
  where "followerId" = auth.uid()::text;
$function$;

revoke all on function public.get_my_following_ids() from public;
revoke all on function public.get_my_following_ids() from anon;
grant execute on function public.get_my_following_ids() to authenticated;
