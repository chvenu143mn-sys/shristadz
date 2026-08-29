-- BUG-6 fix (2/5): is_admin() was not SECURITY DEFINER and is referenced by
-- the users_admin_all policy ON the User table itself. Evaluating the policy
-- called is_admin(), which selected from User, which re-evaluated the policy —
-- recursive RLS evaluation hitting the 54001 stack depth limit. Every
-- authenticated like/comment/follow call that touched User 500'd.

CREATE OR REPLACE FUNCTION public.is_admin()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
  select exists (
    select 1 from public."User" u
    where u."id" = auth.uid()::text
      and (u."isAdmin" = true or u."role" = 'ADMIN')
  )
$function$;

REVOKE ALL ON FUNCTION public.is_admin() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.is_admin() TO authenticated;
