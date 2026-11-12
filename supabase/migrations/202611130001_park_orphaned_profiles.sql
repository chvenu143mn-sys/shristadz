-- 202611130001 — Park orphaned profiles (direct auth.deletions)
--
-- When a user is deleted directly in Supabase Auth (dashboard/API, bypassing
-- the app's delete flow), the auth.users row disappears but the public."User"
-- row survives with live email/username/accountStatus. That orphan keeps
-- resurfacing: the email address stays occupied (forcing parked-email rows
-- for re-registrations), and the old profile remains visible in feeds/search
-- under its original identity.
--
-- This migration adds:
--   1. park_orphaned_profiles() — finds User rows whose auth user no longer
--      exists, soft-deletes their videos, anonymizes the row (mirroring the
--      in-app purge anonymization), records a tombstone of the original email,
--      and writes an AuditLog.
--   2. deleted_email_tombstones — durable record that an email was deleted, so
--      future signups can be checked against it and the address can never
--      silently attach to resurrected data.
--
-- Idempotent; safe to re-run. Apply via the SQL editor / the one-off driver
-- script (scripts/apply-park-orphans.mjs).

create table if not exists public.deleted_email_tombstones (
  email text primary key,
  deleted_at timestamptz not null default now()
);

revoke all on table public.deleted_email_tombstones from public;
grant select on table public.deleted_email_tombstones to authenticated;

create or replace function public.park_orphaned_profiles()
returns jsonb
language plpgsql
security definer
set search_path = 'public', 'pg_temp'
as $function$
declare
  v_now timestamptz := now();
  v_total int := 0;
  v_parked int := 0;
  v_errors text[] := '{}';
  v_row record;
begin
  for v_row in
    select u.id, u.email, u.username, u.name
    from public."User" u
    where u."accountStatus" in ('ACTIVE', 'DEACTIVATED')
      and u.email not like 'deleted\_%'
      and u.email not like 'parked-%'
      and u.email not like 'pending-%'
      and not exists (
        select 1 from auth.users a where a.id::text = u.id
      )
  loop
    v_total := v_total + 1;
    begin
      -- 1. soft-delete the orphan's videos (same as the in-app purge).
      update public."Video"
         set status = 'DELETED', "deletedAt" = v_now
       where "creatorId" = v_row.id and "deletedAt" is null;

      -- 2. anonymize the User row (mirror of purgeAccount anonymization).
      update public."User"
         set name = 'Deleted User',
             username = 'deleted_' || left(replace(v_row.id, '-', ''), 12),
             email = 'deleted_' || left(replace(v_row.id, '-', ''), 12) || '@getnayi.invalid',
             image = null,
             bio = null,
             "isVerified" = false,
             "accountStatus" = 'DELETED',
             "deletedAt" = v_now,
             "purgeAt" = null,
             "restoreSnapshot" = null,
             "totpSecret" = null,
             "totpEnabled" = false,
             "totpConfirmedAt" = null,
             "totpRecoveryCodes" = '{}',
             "mfaEmailEnabled" = false,
             "lastLoginIp" = null,
             "lastLoginUa" = null,
             "videoCount" = 0,
             "followerCount" = 0,
             "followingCount" = 0,
             "likeCount" = 0,
             "updatedAt" = v_now
       where id = v_row.id;

      -- 3. tombstone the original email so it can be recognized later.
      insert into public.deleted_email_tombstones (email, deleted_at)
      values (lower(v_row.email), v_now)
      on conflict (email) do nothing;

      -- 4. audit.
      insert into public."AuditLog" ("userId", "action", "entity", "entityId", "metadata")
      values (v_row.id, 'account.orphan_parked', 'User', v_row.id,
              jsonb_build_object('email', lower(v_row.email), 'parkedAt', v_now));

      v_parked := v_parked + 1;
    exception when others then
      v_errors := v_errors || v_row.id || ':' || sqlerrm;
    end;
  end loop;

  insert into public."AuditLog" ("userId", "action", "entity", "entityId", "metadata")
  values (null, 'account.orphan_park_run', 'User', null,
          jsonb_build_object('total', v_total, 'parked', v_parked, 'errors', v_errors))
  on conflict do nothing;

  return jsonb_build_object('ok', true, 'total', v_total, 'parked', v_parked, 'errors', v_errors);
end;
$function$;

revoke all on function public.park_orphaned_profiles() from public;
grant execute on function public.park_orphaned_profiles() to service_role;
