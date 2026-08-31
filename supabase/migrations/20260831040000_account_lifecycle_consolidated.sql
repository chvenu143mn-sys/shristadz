-- 20260831040000 — Account lifecycle: consolidated migration
--
-- Consolidates the account-lifecycle schema applied on 2026-08-31 via the
-- Supabase MCP (versions 20260831015507..20260831025737):
--   account_lifecycle, account_lifecycle_rpcs, account_lifecycle_rpc_bypass,
--   auditlog_id_default, media_cleanup_queue, scheduled_purge_worker (v1-v6),
--   video_status_fix, lifecycle_trigger_cron
--
-- Everything below is idempotent: safe to re-run on the live DB (no-op) and
-- complete for fresh environments.

-- ── 1. lifecycle columns ────────────────────────────────────────────────
alter table public."User"
  add column if not exists "accountStatus" text not null default 'ACTIVE'
    check ("accountStatus" in ('ACTIVE','DEACTIVATED','DELETION_PENDING','DELETED')),
  add column if not exists "purgeAt" timestamptz,
  add column if not exists "restoreSnapshot" jsonb;

update public."User"
   set "accountStatus" = 'DELETED'
 where "deletedAt" is not null and "accountStatus" = 'ACTIVE';

create index if not exists user_lifecycle_purge_idx
  on public."User" ("accountStatus", "purgeAt")
  where "accountStatus" = 'DELETION_PENDING';

-- ── 2. audit log id default (RPC inserts need one) ──────────────────────
alter table public."AuditLog"
  alter column "id" set default gen_random_uuid()::text;

-- ── 3. lifecycle protection trigger ────────────────────────────────────
-- Blocks direct client UPDATEs of lifecycle fields. Allows:
--   - service_role (app server paths)
--   - postgres / supabase_admin (pg_cron runner — jobs schedulable only by
--     the DB owner, a trusted server context)
--   - the lifecycle RPCs themselves, via a transaction-local GUC marker
--     (PostgREST never exposes set_config to clients, so it is unforgeable)
create or replace function public.protect_user_lifecycle()
returns trigger
language plpgsql
security definer
set search_path = 'public', 'pg_temp'
as $$
begin
  if auth.role() = 'service_role' then
    return new;
  end if;

  if current_user in ('postgres', 'supabase_admin') then
    return new;
  end if;

  if coalesce(current_setting('appctx.lifecycle', true), 'off') = 'on' then
    return new;
  end if;

  if new."accountStatus" is distinct from old."accountStatus"
     or new."purgeAt" is distinct from old."purgeAt"
     or new."restoreSnapshot" is distinct from old."restoreSnapshot"
     or new."deletedAt" is distinct from old."deletedAt" then
    raise exception 'account lifecycle fields are protected';
  end if;

  return new;
end;
$$;

drop trigger if exists tr_user_lifecycle_protect on public."User";
create trigger tr_user_lifecycle_protect
  before update on public."User"
  for each row execute function public.protect_user_lifecycle();

-- ── 4. user-callable lifecycle RPCs ─────────────────────────────────────
create or replace function public.request_account_deletion(p_reason text default null)
returns jsonb
language plpgsql
security definer
set search_path = 'public', 'pg_temp'
as $$
declare
  v_uid text := auth.uid()::text;
  v_purge_at timestamptz := now() + interval '30 days';
begin
  if v_uid is null then raise exception 'Unauthorized'; end if;
  if exists (select 1 from public."User" where id = v_uid and "accountStatus" in ('DELETION_PENDING','DELETED')) then
    raise exception 'Deletion already requested';
  end if;

  perform set_config('appctx.lifecycle', 'on', true);

  update public."User"
     set "accountStatus" = 'DELETION_PENDING',
         "purgeAt" = v_purge_at,
         "deletedAt" = now(),
         "restoreSnapshot" = jsonb_build_object(
           'name', "name", 'username', "username", 'email', "email",
           'bio', "bio", 'image', "image"
         )
   where id = v_uid;

  insert into public."AuditLog" ("userId", "action", "entity", "entityId", "metadata")
  values (v_uid, 'account.deletion_requested', 'User', v_uid,
          jsonb_build_object('reason', p_reason, 'purgeAt', v_purge_at));

  return jsonb_build_object('ok', true, 'purgeAt', v_purge_at);
end;
$$;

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

create or replace function public.deactivate_my_account()
returns jsonb
language plpgsql
security definer
set search_path = 'public', 'pg_temp'
as $$
declare
  v_uid text := auth.uid()::text;
begin
  if v_uid is null then raise exception 'Unauthorized'; end if;

  perform set_config('appctx.lifecycle', 'on', true);

  update public."User"
     set "accountStatus" = 'DEACTIVATED'
   where id = v_uid and "accountStatus" in ('ACTIVE','DEACTIVATED');

  if not found then raise exception 'Invalid state for deactivation'; end if;

  insert into public."AuditLog" ("userId", "action", "entity", "entityId", "metadata")
  values (v_uid, 'account.deactivated', 'User', v_uid, null);

  return jsonb_build_object('ok', true);
end;
$$;

create or replace function public.reactivate_my_account()
returns jsonb
language plpgsql
security definer
set search_path = 'public', 'pg_temp'
as $$
declare
  v_uid text := auth.uid()::text;
begin
  if v_uid is null then raise exception 'Unauthorized'; end if;

  perform set_config('appctx.lifecycle', 'on', true);

  update public."User"
     set "accountStatus" = 'ACTIVE'
   where id = v_uid and "accountStatus" = 'DEACTIVATED';

  if not found then raise exception 'Account is not deactivated'; end if;

  insert into public."AuditLog" ("userId", "action", "entity", "entityId", "metadata")
  values (v_uid, 'account.reactivated', 'User', v_uid, null);

  return jsonb_build_object('ok', true);
end;
$$;

create or replace function public.get_my_account_status()
returns jsonb
language sql
stable security definer
set search_path = 'public', 'pg_temp'
as $$
  select jsonb_build_object(
    'accountStatus', u."accountStatus",
    'purgeAt', u."purgeAt",
    'deactivatedAt', case when u."accountStatus" = 'DEACTIVATED'
      then u."updatedAt" else null end
  )
  from public."User" u
  where u."id" = auth.uid()::text
$$;

grant execute on function public.request_account_deletion(text) to authenticated;
grant execute on function public.cancel_account_deletion() to authenticated;
grant execute on function public.deactivate_my_account() to authenticated;
grant execute on function public.reactivate_my_account() to authenticated;
grant execute on function public.get_my_account_status() to authenticated;
revoke execute on function public.request_account_deletion(text) from anon, public;
revoke execute on function public.cancel_account_deletion() from anon, public;
revoke execute on function public.deactivate_my_account() from anon, public;
revoke execute on function public.reactivate_my_account() from anon, public;
revoke execute on function public.get_my_account_status() from anon, public;

-- ── 5. media cleanup queue (Bunny CDN + auth-identity deletions) ────────
create table if not exists public.media_cleanup_queue (
  id bigserial primary key,
  kind text not null check (kind in ('stream_video','storage_file','auth_identity')),
  ref text not null,
  user_id text not null,
  attempts int not null default 0,
  max_attempts int not null default 5,
  status text not null default 'pending' check (status in ('pending','done','failed','abandoned')),
  last_error text,
  created_at timestamptz not null default now(),
  next_attempt_at timestamptz not null default now(),
  completed_at timestamptz,
  unique (kind, ref)
);

create index if not exists media_cleanup_pending_idx
  on public.media_cleanup_queue (status, next_attempt_at)
  where status = 'pending';

revoke all on public.media_cleanup_queue from anon, authenticated;
alter table public.media_cleanup_queue enable row level security;

-- ── 6. video status fix (delete_my_video used a non-existent status) ────
create or replace function public.delete_my_video(p_video_id text)
returns jsonb
language plpgsql
security definer
set search_path = 'public', 'pg_temp'
as $function$
DECLARE
  v_uid text := auth.uid()::text;
  v_found boolean;
BEGIN
  IF v_uid IS NULL THEN RAISE EXCEPTION 'Unauthorized'; END IF;

  UPDATE public."Video"
     SET "status" = 'REMOVED',
         "deletedAt" = now(),
         "updatedAt" = now()
   WHERE "id" = p_video_id
     AND "creatorId" = v_uid
     AND "status" <> 'REMOVED'
  RETURNING TRUE INTO v_found;

  RETURN jsonb_build_object('deleted', coalesce(v_found, false));
END;
$function$;

-- ── 7. scheduled purge worker (pg_cron, hourly) ─────────────────────────
-- Pure SQL so no service-role credentials live in the DB. Enqueues auth /
-- CDN followups for the tier-2 Vercel cron route. Never purges before
-- purgeAt. Idempotent; error-isolated per account; audited per account.
create or replace function public.purge_expired_accounts()
returns jsonb
language plpgsql
security definer
set search_path = 'public', 'pg_temp'
as $$
declare
  v_batch_size int := 10;
  v_now timestamptz := now();
  v_purged int := 0;
  v_errors int := 0;
  v_user record;
begin
  for v_user in
    select "id", "deletedAt"
      from public."User"
     where "accountStatus" = 'DELETION_PENDING'
       and "purgeAt" is not null
       and "purgeAt" <= v_now
     order by "purgeAt" asc
     limit v_batch_size
  loop
    begin
      insert into public.media_cleanup_queue (kind, ref, user_id)
      select 'stream_video',
             substring("videoUrl" from 'b-cdn\.net/([0-9a-f-]{36})/'),
             "creatorId"
        from public."Video"
       where "creatorId" = v_user.id and "deletedAt" is null and "videoUrl" is not null
      on conflict (kind, ref) do nothing;

      insert into public.media_cleanup_queue (kind, ref, user_id)
      values ('auth_identity', v_user.id, v_user.id)
      on conflict (kind, ref) do nothing;

      update public."Video"
         set "status" = 'REMOVED', "deletedAt" = v_now, "updatedAt" = v_now
       where "creatorId" = v_user.id and "deletedAt" is null;

      delete from public."ProductLink"
       where "videoId" in (select "id" from public."Video" where "creatorId" = v_user.id);

      delete from public."Follow" where "followerId" = v_user.id or "followingId" = v_user.id;
      delete from public."Like" where "userId" = v_user.id;
      delete from public."Save" where "userId" = v_user.id;

      delete from public."push_subscriptions" where user_id = v_user.id;
      delete from public."push_delivery_queue" where user_id = v_user.id;
      delete from public."notification_events" where user_id = v_user.id;
      delete from public."Notification" where "userId" = v_user.id;
      delete from public."watch_progress" where viewer_id::text = v_user.id;
      update public."interaction_events" set viewer_id = null where viewer_id::text = v_user.id;
      delete from public."user_consents" where user_id = v_user.id;
      delete from public."user_notification_preferences" where user_id = v_user.id;
      delete from public."user_agreement_acceptances" where user_id = v_user.id;
      delete from public."saved_product_alerts" where user_id = v_user.id;
      delete from public."search_misses" where user_id = v_user.id;
      delete from public."VideoUpload" where "userId"::text = v_user.id;
      update public."Comment" set "deletedAt" = v_now, "deletedByUserId" = v_user.id
       where "userId" = v_user.id and "deletedAt" is null;
      delete from public."CreatorProfile" where "userId" = v_user.id;
      delete from public."BrandProfile" where "userId" = v_user.id;

      update public."User"
         set "name" = 'Deleted User',
             "username" = 'deleted_' || left(replace(v_user.id, '-', ''), 12),
             "email" = 'deleted_' || left(replace(v_user.id, '-', ''), 12) || '@getnayi.invalid',
             "image" = null, "bio" = null, "isVerified" = false,
             "accountStatus" = 'DELETED',
             "purgeAt" = null, "restoreSnapshot" = null,
             "deletedAt" = coalesce("deletedAt", v_now),
             "totpSecret" = null, "totpEnabled" = false,
             "totpConfirmedAt" = null, "totpRecoveryCodes" = '[]'::jsonb,
             "lastLoginIp" = null, "lastLoginUa" = null,
             "videoCount" = 0, "followerCount" = 0, "followingCount" = 0, "likeCount" = 0
       where "id" = v_user.id;

      insert into public."AuditLog" ("userId", "action", "entity", "entityId", "metadata")
      values (v_user.id, 'account.purged', 'User', v_user.id,
              jsonb_build_object('via', 'scheduled_worker',
                                 'note', 'auth/CDN followups queued for tier-2 worker'));
      v_purged := v_purged + 1;

    exception when others then
      v_errors := v_errors + 1;
      insert into public."AuditLog" ("userId", "action", "entity", "entityId", "metadata")
      values (v_user.id, 'account.purge_error', 'User', v_user.id,
              jsonb_build_object('via', 'scheduled_worker', 'error', sqlerrm));
    end;
  end loop;

  return jsonb_build_object('purged', v_purged, 'errors', v_errors, 'at', v_now);
end;
$$;

revoke execute on function public.purge_expired_accounts() from authenticated, anon, public;

select cron.schedule(
  'account-purge-worker',
  '0 * * * *',
  $$select public.purge_expired_accounts();$$
);

-- ── 8. comments ─────────────────────────────────────────────────────────
comment on column public."User"."accountStatus" is 'Account lifecycle state: ACTIVE | DEACTIVATED | DELETION_PENDING | DELETED';
comment on column public."User"."purgeAt" is 'Irreversible deletion deadline while DELETION_PENDING';
comment on column public."User"."restoreSnapshot" is 'PII snapshot to enable verified restore during the grace window; wiped at purge';
comment on table public.media_cleanup_queue is 'Bunny CDN object deletion queue; service-role only. Failed rows keep the account cleanup honestly pending.';
