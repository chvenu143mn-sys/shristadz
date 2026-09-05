-- 20260905101509_h335_cancel_deletion_conflict.sql
-- H3-35: cancel_account_deletion restored the snapshot username/email blindly —
-- if another account claimed the handle (or address) during the
-- DELETION_PENDING window, the restore either violated a unique constraint
-- (aborting mid-restore) or silently bricked the account. Fix (minimal): before
-- restoring, re-check username/email uniqueness excluding self; on conflict
-- raise 'Handle reclaimed — contact support' (safe, explicit — no silent
-- restore with nulled identity). Restore path otherwise unchanged.
-- Body based on 20260831040000 cancel_account_deletion.
-- Apply via Supabase SQL editor / supabase MCP. NOT safe for prisma db push.
-- Rollback: re-apply 20260831040000 cancel_account_deletion.

create or replace function public.cancel_account_deletion()
returns jsonb
language plpgsql
security definer
set search_path = 'public', 'pg_temp'
as $$
declare
  v_uid text := auth.uid()::text;
  v_snap jsonb;
begin
  if v_uid is null then raise exception 'Unauthorized'; end if;

  select "restoreSnapshot" into v_snap from public."User" where id = v_uid for update;
  if v_snap is null then raise exception 'No deletion pending'; end if;

  if exists (select 1 from public."User"
              where "id" <> v_uid
                and ((v_snap->>'username' is not null and "username" = v_snap->>'username')
                  or (v_snap->>'email' is not null and "email" = v_snap->>'email'))) then
    raise exception 'Handle reclaimed — contact support';
  end if;

  perform set_config('appctx.lifecycle', 'on', true);

  update public."User"
     set "accountStatus" = 'ACTIVE',
         "purgeAt" = null,
         "deletedAt" = null,
         "restoreSnapshot" = null,
         "name" = v_snap->>'name',
         "username" = v_snap->>'username',
         "email" = v_snap->>'email',
         "bio" = nullif(v_snap->>'bio','null'),
         "image" = nullif(v_snap->>'image','null')
   where id = v_uid;

  insert into public."AuditLog" ("userId", "action", "entity", "entityId", "metadata")
  values (v_uid, 'account.deletion_cancelled', 'User', v_uid, null);

  return jsonb_build_object('ok', true);
end;
$$;

grant execute on function public.cancel_account_deletion() to authenticated;
revoke execute on function public.cancel_account_deletion() from anon, public;
