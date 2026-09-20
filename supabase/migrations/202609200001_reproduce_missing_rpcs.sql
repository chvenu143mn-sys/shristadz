-- Reproduce RPCs that exist in the live database but were missing from
-- migration history. Verified against live definitions (2026-09-20) via
-- pg_get_functiondef — do not alter semantics.
--
-- get_my_auth_profile(): auth-scoped profile read used by src/lib/session.ts
--   and apps/admin/src/lib/session.ts (getCurrentUser).
-- find_user_by_plan_ref(): provider-ref -> user resolution used by the
--   Razorpay webhook (src/lib/subscriptions.ts).

create or replace function public.get_my_auth_profile()
returns table(
  id text,
  email text,
  username text,
  name text,
  image text,
  role text,
  "isAdmin" boolean,
  "isVerified" boolean
)
language sql
stable
security definer
set search_path to 'public'
as $function$
  select u."id", u."email", u."username", u."name", u."image",
         u."role", u."isAdmin", u."isVerified"
  from public."User" u
  where u."id" = auth.uid()::text
$function$;

revoke all on function public.get_my_auth_profile() from public;
grant execute on function public.get_my_auth_profile() to authenticated, service_role;

create or replace function public.find_user_by_plan_ref(p_provider_ref text)
returns table(
  user_id text,
  plan text,
  status text,
  renews_at timestamp with time zone
)
language sql
stable
security definer
set search_path to 'public', 'pg_temp'
as $function$
  select u.id, u.plan, u."planStatus", u."planRenewsAt"
    from public."User" u
   where u."planRef" = p_provider_ref
   limit 1;
$function$;

revoke all on function public.find_user_by_plan_ref(text) from public;
grant execute on function public.find_user_by_plan_ref(text) to service_role;
