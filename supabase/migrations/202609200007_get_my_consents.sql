-- 202609200007 — get_my_consents RPC
-- Replaces the direct .from("user_consents") reads in
--   src/app/api/legal/consent/route.ts (GET)
--   src/app/(main)/settings/legal/consent/page.tsx
-- The table already has an owner-scoped RLS SELECT policy (user_consents_read_own),
-- so these reads are safe today. This RPC consolidates the legal module's pattern
-- of routing reads through SECURITY DEFINER functions, consistent with
-- get_my_legal_status, withdraw_consent, accept_legal_version, etc.

create or replace function public.get_my_consents()
returns jsonb
language sql
stable
security definer
set search_path to 'public', 'pg_temp'
as $function$
  select coalesce(jsonb_agg(jsonb_build_object(
    'purpose', purpose,
    'status', status,
    'granted_at', granted_at,
    'withdrawn_at', withdrawn_at,
    'updated_at', updated_at
  ) order by purpose) filter (where purpose is not null), '[]'::jsonb)
  from public.user_consents
  where user_id = auth.uid()::text;
$function$;

revoke all on function public.get_my_consents() from public;
revoke all on function public.get_my_consents() from anon;
grant execute on function public.get_my_consents() to authenticated;
