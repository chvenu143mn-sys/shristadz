-- Security hardening pass (2026-08-20):
--   1. webhook_events: fingerprint dedupe (webhook replay guard)
--   2. Block table + RPCs (real blocking backend — replaces the hardcoded mock UI)
--   3. Comment soft-delete (deletedAt + delete_comment RPC) + block-filtered reads
--   4. get_feed_videos: exclude blocked creators (both directions)
--   5. User login metadata (new-device detection) + update_my_login_meta RPC
--   6. admin_audit_log / security_events: make immutable (revoke UPDATE/DELETE + trigger)
--
-- Apply via Supabase SQL editor / supabase CLI. NOT Prisma-modeled (except the
-- User columns, which Prisma ignores safely); never accept `prisma db push` drop
-- proposals for objects created here.

-- ── 1. Webhook replay/dedupe fingerprint ────────────────────────────────
alter table webhook_events
  add column if not exists fingerprint text;

create unique index if not exists webhook_events_fingerprint_uidx
  on webhook_events (fingerprint) where fingerprint is not null;

-- ── 2. Block table ──────────────────────────────────────────────────────
create table if not exists public."Block" (
  "id" text primary key default gen_random_uuid()::text,
  "blockerId" text not null,
  "blockedId" text not null,
  "createdAt" timestamptz not null default now(),
  unique ("blockerId", "blockedId")
);

create index if not exists "Block_blockedId_idx" on public."Block" ("blockedId");
create index if not exists "Block_blockerId_idx" on public."Block" ("blockerId");

-- RLS with NO policies: direct table access is closed; all user interaction
-- goes through the security-definer RPCs below. service_role bypasses RLS.
alter table public."Block" enable row level security;

-- Block a user (no self-block, no double-block, no blocking missing users).
create or replace function public.block_user(p_blocked_id text)
returns void
language plpgsql
security definer
set search_path to 'public', 'pg_temp'
as $$
declare
  v_uid text := auth.uid()::text;
begin
  if v_uid is null then
    raise exception 'Unauthorized';
  end if;
  if p_blocked_id is null or btrim(p_blocked_id) = '' then
    raise exception 'Invalid user';
  end if;
  if p_blocked_id = v_uid then
    raise exception 'Cannot block yourself';
  end if;
  if not exists (select 1 from public."User" where "id" = p_blocked_id) then
    raise exception 'User not found';
  end if;
  insert into public."Block" ("blockerId", "blockedId")
  values (v_uid, p_blocked_id)
  on conflict ("blockerId", "blockedId") do nothing;
end;
$$;

grant execute on function public.block_user(text) to authenticated;

create or replace function public.unblock_user(p_blocked_id text)
returns void
language plpgsql
security definer
set search_path to 'public', 'pg_temp'
as $$
declare
  v_uid text := auth.uid()::text;
begin
  if v_uid is null then
    raise exception 'Unauthorized';
  end if;
  delete from public."Block"
  where "blockerId" = v_uid and "blockedId" = p_blocked_id;
end;
$$;

grant execute on function public.unblock_user(text) to authenticated;

create or replace function public.is_user_blocked(p_blocker_id text, p_target_id text)
returns boolean
language sql
security definer
stable
set search_path to 'public', 'pg_temp'
as $$
  select exists (
    select 1 from public."Block"
    where "blockerId" = p_blocker_id and "blockedId" = p_target_id
  );
$$;

grant execute on function public.is_user_blocked(text, text) to authenticated;

-- Blocked list for the settings page (blocked user + blockedAt).
create or replace function public.get_my_blocked_users()
returns jsonb
language sql
security definer
stable
set search_path to 'public', 'pg_temp'
as $$
  select coalesce(jsonb_agg(jsonb_build_object(
    'id', u."id",
    'name', u."name",
    'username', u."username",
    'image', u."image",
    'blockedAt', b."createdAt"
  ) order by b."createdAt" desc), '[]'::jsonb)
  from public."Block" b
  join public."User" u on u."id" = b."blockedId"
  where b."blockerId" = auth.uid()::text;
$$;

grant execute on function public.get_my_blocked_users() to authenticated;

-- All user IDs this viewer has blocked (used by routes for JS-side filtering).
create or replace function public.get_blocked_user_ids()
returns jsonb
language sql
security definer
stable
set search_path to 'public', 'pg_temp'
as $$
  select coalesce(jsonb_agg("blockedId"), '[]'::jsonb)
  from public."Block"
  where "blockerId" = auth.uid()::text;
$$;

grant execute on function public.get_blocked_user_ids() to authenticated;

-- ── 3. Comment soft-delete + block-filtered reads ───────────────────────
alter table public."Comment"
  add column if not exists "deletedAt" timestamptz,
  add column if not exists "deletedByUserId" text;

create index if not exists "Comment_deletedAt_idx" on public."Comment" ("deletedAt");

-- Only the comment author (or an admin via service_role) may soft-delete.
create or replace function protect_comment_delete()
returns trigger
language plpgsql
as $$
begin
  if NEW."deletedAt" is not null then
    if auth.role() <> 'service_role'
       and auth.uid()::text <> OLD."userId" then
      raise exception 'Cannot delete this comment';
    end if;
    NEW."deletedByUserId" := auth.uid()::text;
  end if;
  return NEW;
end;
$$;

drop trigger if exists tr_comment_delete_protect on public."Comment";
create trigger tr_comment_delete_protect
  before update on public."Comment"
  for each row
  execute function protect_comment_delete();

-- Soft-delete for comment authors (admins use the service-role path).
create or replace function public.delete_comment(p_comment_id text)
returns void
language plpgsql
security definer
set search_path to 'public', 'pg_temp'
as $$
declare
  v_uid text := auth.uid()::text;
begin
  if v_uid is null then
    raise exception 'Unauthorized';
  end if;
  if p_comment_id is null or btrim(p_comment_id) = '' then
    raise exception 'Invalid comment';
  end if;
  if not exists (
    select 1 from public."Comment"
    where "id" = p_comment_id and "userId" = v_uid
  ) then
    raise exception 'Not found';
  end if;
  update public."Comment"
  set "deletedAt" = now(), "deletedByUserId" = v_uid
  where "id" = p_comment_id;
end;
$$;

grant execute on function public.delete_comment(text) to authenticated;

-- Block-filtered comment list (replaces the MCP-created get_video_comments for
-- reads). Hides soft-deleted comments and comments from blocked users in
-- either direction. Shape matches what the app's comment sheet consumes.
create or replace function public.get_public_video_comments(
  p_video_id text,
  p_cursor_ts timestamp with time zone default null,
  p_cursor_id text default null,
  p_limit integer default 20
)
returns jsonb
language plpgsql
security definer
set search_path to 'public', 'pg_temp'
as $$
declare
  v_viewer_id text := auth.uid()::text;
  v_limit int := greatest(least(coalesce(p_limit, 20), 50), 1);
  v_comments jsonb;
begin
  select coalesce(jsonb_agg(jsonb_build_object(
    'id', c."id",
    'videoId', c."videoId",
    'text', c."text",
    'createdAt', c."createdAt",
    'likeCount', 0,
    'isLiked', false,
    'isCreator', v."creatorId" = c."userId",
    'replyCount', 0,
    'user', jsonb_build_object(
      'id', u."id",
      'name', u."name",
      'username', u."username",
      'image', u."image",
      'isVerified', u."isVerified"
    )
  ) order by c."createdAt" desc, c."id" desc), '[]'::jsonb)
  into v_comments
  from public."Comment" c
  join public."User" u on u."id" = c."userId"
  join public."Video" v on v."id" = c."videoId"
  where c."videoId" = p_video_id
    and c."deletedAt" is null
    and (v_viewer_id is null or not exists (
      select 1 from public."Block" b
      where (b."blockerId" = v_viewer_id and b."blockedId" = c."userId")
         or (b."blockerId" = c."userId" and b."blockedId" = v_viewer_id)
    ))
    and (
      p_cursor_ts is null
      or c."createdAt" < p_cursor_ts
      or (c."createdAt" = p_cursor_ts and p_cursor_id is not null and c."id" < p_cursor_id)
    )
  limit v_limit + 1;

  return jsonb_build_object(
    'comments', (select jsonb_agg(j) from jsonb_array_elements(v_comments) j limit v_limit),
    'nextCursor', case when jsonb_array_length(v_comments) > v_limit
      then (
        select concat(j->>'createdAt', '|', j->>'id')
        from jsonb_array_elements(v_comments) j
        order by (j->>'createdAt') desc, (j->>'id') desc
        limit 1 offset v_limit - 1
      )
      else null end
  );
end;
$$;

revoke all on function public.get_public_video_comments(text, timestamp with time zone, text, integer) from public;
grant execute on function public.get_public_video_comments(text, timestamp with time zone, text, integer) to anon, authenticated;

-- ── 4. Feed: exclude blocked creators (both directions) ─────────────────
-- Full superset of the previously-applied signature; only the WHERE clause
-- changes (blocked-relationship exclusion).
create or replace function public.get_feed_videos(
  p_limit integer default 10,
  p_cursor_ts timestamp with time zone default null,
  p_cursor_id text default null,
  p_creator_id text default null,
  p_category_slug text default null,
  p_creator_ids text[] default null,
  p_viewer_id text default null -- KEEP PARAM but DON'T TRUST IT
)
returns jsonb
language plpgsql
security definer
set search_path to 'public', 'pg_temp'
as $$
declare
  v_limit int := greatest(least(coalesce(p_limit, 10), 50), 1);
  v_actual_viewer_id text;
  v_videos jsonb;
begin
  begin
    v_actual_viewer_id := auth.uid()::text;
  exception when others then
    v_actual_viewer_id := null;
  end;

  select coalesce(jsonb_agg(jsonb_build_object(
    'id', v."id",
    'title', v."title",
    'description', v."description",
    'videoUrl', v."videoUrl",
    'thumbnailUrl', v."thumbnailUrl",
    'duration', v."duration",
    'contentType', v."contentType",
    'disclosure', v."disclosure",
    'viewCount', v."viewCount",
    'likeCount', coalesce(v."likeCount", 0),
    'commentCount', coalesce(v."commentCount", 0),
    'saveCount', coalesce(v."saveCount", 0),
    'isLiked', exists (
      select 1 from public."Like" l where l."videoId" = v."id" and l."userId" = v_actual_viewer_id
    ),
    'isSaved', exists (
      select 1 from public."Save" s where s."videoId" = v."id" and s."userId" = v_actual_viewer_id
    ),
    'createdAt', v."createdAt",
    'category', case when c."id" is null then null
      else jsonb_build_object('slug', c."slug", 'name', c."name") end,
    'creator', jsonb_build_object(
      'id', u."id",
      'username', u."username",
      'name', u."name",
      'image', u."image",
      'isVerified', u."isVerified",
      'followerCount', u."followerCount",
      'displayName', cp."displayName",
      'isFollowing', exists (
        select 1 from public."Follow" f
        where f."followerId" = v_actual_viewer_id and f."followingId" = u."id"
      )
    ),
    'products', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', p."id",
        'title', p."title",
        'url', p."url",
        'price', p."price",
        'imageUrl', p."imageUrl",
        'isAffiliate', p."isAffiliate",
        'storeName', p."storeName",
        'goodFor', p."goodFor",
        'skipIf', p."skipIf",
        'urlCheckedAt', p."urlCheckedAt"
      ) order by p."id")
      from public."ProductLink" p where p."videoId" = v."id"
      limit 1
    ), '[]'::jsonb)
  ) order by v."createdAt" desc, v."id" desc), '[]'::jsonb)
  into v_videos
  from public."Video" v
  join public."User" u on u."id" = v."creatorId"
  left join public."CreatorProfile" cp on cp."userId" = u."id"
  left join public."Category" c on c."id" = v."categoryId"
  where v."status" = 'PUBLISHED'
    and (p_creator_id is null or u."id" = p_creator_id)
    and (p_category_slug is null or c."slug" = p_category_slug)
    and (p_creator_ids is null or u."id" = any(p_creator_ids))
    and (v_actual_viewer_id is null or not exists (
      select 1 from public."Block" b
      where (b."blockerId" = v_actual_viewer_id and b."blockedId" = u."id")
         or (b."blockerId" = u."id" and b."blockedId" = v_actual_viewer_id)
    ))
    and (
      p_cursor_ts is null
      or v."createdAt" < p_cursor_ts
      or (v."createdAt" = p_cursor_ts and p_cursor_id is not null and v."id" < p_cursor_id)
    )
  limit v_limit + 1;

  return jsonb_build_object(
    'videos', (select jsonb_agg(j) from jsonb_array_elements(v_videos) j limit v_limit),
    'nextCursor', case when jsonb_array_length(v_videos) > v_limit
      then (
        select concat(j->>'createdAt', '|', j->>'id')
        from jsonb_array_elements(v_videos) j
        order by (j->>'createdAt') desc, (j->>'id') desc
        limit 1 offset v_limit - 1
      )
      else null end,
    'viewerId', v_actual_viewer_id
  );
end;
$$;

revoke all on function public.get_feed_videos from public;
grant execute on function public.get_feed_videos to anon, authenticated, service_role;

-- ── 5. Login metadata (new-device detection) ─────────────────────────────
alter table public."User"
  add column if not exists "lastLoginAt" timestamptz,
  add column if not exists "lastLoginIp" text,
  add column if not exists "lastLoginUa" text;

create or replace function public.update_my_login_meta(p_ip text, p_ua text)
returns jsonb
language plpgsql
security definer
set search_path to 'public', 'pg_temp'
as $$
declare
  v_uid text := auth.uid()::text;
  v_prev jsonb;
begin
  if v_uid is null then
    raise exception 'Unauthorized';
  end if;

  select jsonb_build_object(
    'ip', "lastLoginIp",
    'ua', "lastLoginUa",
    'at', "lastLoginAt"
  ) into v_prev
  from public."User" where "id" = v_uid;

  update public."User"
  set "lastLoginIp" = p_ip,
      "lastLoginUa" = left(coalesce(p_ua, ''), 512),
      "lastLoginAt" = now(),
      "updatedAt" = now()
  where "id" = v_uid;

  return jsonb_build_object(
    'firstLogin', v_prev is null or v_prev->>'at' is null,
    'prevIp', v_prev->>'ip',
    'prevUa', v_prev->>'ua',
    'prevAt', v_prev->>'at'
  );
end;
$$;

grant execute on function public.update_my_login_meta(text, text) to authenticated;

-- ── 6. Immutable audit trails ────────────────────────────────────────────
-- Revoke UPDATE/DELETE from every role (service_role included): audit rows are
-- insert-only by design. A trigger hard-blocks writes even if grants change.
do $$
begin
  if to_regclass('public.admin_audit_log') is not null then
    revoke update, delete on public.admin_audit_log from public;
    revoke update, delete on public.admin_audit_log from service_role;
    execute '
      create or replace function public.admin_audit_log_immutable()
      returns trigger
      language plpgsql
      as $f$ begin raise exception ''audit log is append-only''; return null; end; $f$';
    execute '
      drop trigger if exists tr_admin_audit_log_immutable on public.admin_audit_log';
    execute '
      create trigger tr_admin_audit_log_immutable
        before update or delete on public.admin_audit_log
        for each row execute function public.admin_audit_log_immutable()';
  end if;
end;
$$;

do $$
begin
  if to_regclass('public.security_events') is not null then
    revoke update, delete on public.security_events from public;
    revoke update, delete on public.security_events from service_role;
    execute '
      create or replace function public.security_events_immutable()
      returns trigger
      language plpgsql
      as $f$ begin raise exception ''security events are append-only''; return null; end; $f$';
    execute '
      drop trigger if exists tr_security_events_immutable on public.security_events';
    execute '
      create trigger tr_security_events_immutable
        before update or delete on public.security_events
        for each row execute function public.security_events_immutable()';
  end if;
end;
$$;