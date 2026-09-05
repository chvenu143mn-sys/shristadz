-- 20260905100500_gf21_upload_idempotency.sql
-- GF-21: idempotency_key on VideoUpload + partial UNIQUE index; create_upload_session
-- accepts an optional key and returns true on replay without minting a new row.
-- Body rebuilt from the LIVE definition (verified 2026-09-05 via
-- pg_get_functiondef) — daily cap (20), 24h pending cleanup and expiresAt are
-- preserved verbatim; only the key handling is added.
-- Apply via Supabase SQL editor / supabase MCP. NOT safe for prisma db push.
-- Rollback: drop function public.create_upload_session(text, text); recreate 1-arg
-- version (daily cap + cleanup, no key); drop index "VideoUpload_idempotency_key_idx";
-- alter table public."VideoUpload" drop column if exists idempotency_key;

alter table public."VideoUpload" add column if not exists idempotency_key text;

create unique index if not exists "VideoUpload_idempotency_key_idx"
  on public."VideoUpload" (idempotency_key)
  where idempotency_key is not null;

create or replace function public.create_upload_session(p_guid text, p_idempotency_key text default null)
returns boolean
language plpgsql
security definer
set search_path to 'public', 'pg_temp'
as $function$
declare
  v_uid uuid := (select auth.uid());
  v_daily int := 20;
  v_today_count int;
  v_key text := nullif(btrim(coalesce(p_idempotency_key, '')), '');
begin
  if v_uid is null then
    return false;
  end if;
  if p_guid !~ '^[a-zA-Z0-9-]{8,64}$' then
    return false;
  end if;

  -- Idempotent replay: same user + key already bound -> success, no new row.
  if v_key is not null then
    if exists (select 1 from public."VideoUpload" where idempotency_key = v_key and "userId" = v_uid) then
      return true;
    end if;
  end if;

  delete from public."VideoUpload"
  where "userId" = v_uid
    and "status" = 'pending'
    and "createdAt" < now() - interval '24 hours';

  select count(*) into v_today_count
  from public."VideoUpload"
  where "userId" = v_uid
    and "createdAt" >= (now() at time zone 'utc')::date;
  if v_today_count >= v_daily then
    return false;
  end if;

  begin
    insert into public."VideoUpload" ("guid", "userId", idempotency_key)
    values (p_guid, v_uid, v_key)
    on conflict ("guid") do nothing;
  exception when others then
    return false;
  end;
  if exists (select 1 from public."VideoUpload" where "guid" = p_guid and "userId" = v_uid) then
    return true;
  end if;
  return false;
end;
$function$;

revoke all on function public.create_upload_session(text, text) from public;
grant execute on function public.create_upload_session(text, text) to authenticated, service_role;

-- Retire the 1-arg overload so app calls using named notation resolve to the new
-- 2-arg version via its default (route calls with { p_guid } — verified).

-- DONE 2026-09-05 (no further app change needed): the create-upload route now
-- checks for an existing pending row by key BEFORE minting and resumes the SAME
-- guid with fresh TUS credentials (see route.test.ts); usePublish mints the key
-- at file-pick time. True replay without a second Bunny object.
drop function if exists public.create_upload_session(text);

-- FOLLOW-UP: full replay-same-guid needs an app change (send the key BEFORE Bunny
-- mint so the RPC can return the existing guid; requires a text return type).
