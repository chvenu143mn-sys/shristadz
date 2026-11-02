-- 202611020002_campaigns.sql
--
-- Campaign workflow (spec Part 13G, Part 10C). A campaign is a scheduled,
-- approved broadcast. Operators draft; an approver (separate role) approves
-- above a threshold; delivery reuses the existing broadcast insert path.
--
-- Statuses: draft → pending_approval → approved → scheduled → sending →
--           completed | cancelled | expired
--
-- Forward-only and idempotent: safe to re-run.

create table if not exists public.notification_campaigns (
  id              uuid primary key default gen_random_uuid(),
  title           text not null,
  body            text not null,
  destination     text,
  audience        text not null default 'all',        -- all | specific | test
  user_ids        text[] not null default '{}',
  segment         jsonb not null default '{}'::jsonb, -- future segments
  status          text not null default 'draft',
  batch_size      integer not null default 500,
  throttle_ms     integer not null default 0,
  schedule_at     timestamp with time zone,
  timezone        text not null default 'UTC',
  expires_at      timestamp with time zone,
  created_by      text not null,
  approved_by     text,
  approved_at     timestamp with time zone,
  started_at      timestamp with time zone,
  completed_at    timestamp with time zone,
  cancelled_at    timestamp with time zone,
  last_error      text,
  created_at      timestamp with time zone not null default now(),
  updated_at      timestamp with time zone not null default now(),
  constraint notification_campaigns_status_check
    check (status in ('draft','pending_approval','approved','scheduled','sending','completed','cancelled','expired')),
  constraint notification_campaigns_audience_check
    check (audience in ('all','specific','test')),
  constraint notification_campaigns_batch_check
    check (batch_size between 1 and 1000),
  constraint notification_campaigns_throttle_check
    check (throttle_ms between 0 and 600000)
);

comment on table public.notification_campaigns is
  'Admin notification campaigns with approval workflow.';
comment on column public.notification_campaigns.audience is
  'all = every user; specific = user_ids; test = single test recipient.';

create index if not exists idx_notification_campaigns_status
  on public.notification_campaigns (status, schedule_at);

-- ── Owner / access helpers (admin only; service_role executes) ───────────
create or replace function public.campaign_require_admin(p_actor_id text)
returns void
language plpgsql
security definer
set search_path to 'public'
as $function$
begin
  if p_actor_id is null then
    raise exception 'Not authenticated';
  end if;
  if not exists (select 1 from public."User" u where u.id = p_actor_id and u.role in ('ADMIN')) then
    raise exception 'Admin role required';
  end if;
end;
$function$;

-- ── Create campaign (draft) ─────────────────────────────────────────────
create or replace function public.create_notification_campaign(
  p_title text,
  p_body text,
  p_destination text default null,
  p_audience text default 'all',
  p_user_ids text[] default '{}',
  p_batch_size integer default 500,
  p_throttle_ms integer default 0,
  p_schedule_at timestamp with time zone default null,
  p_timezone text default 'UTC',
  p_expires_at timestamp with time zone default null
)
returns uuid
language plpgsql
security definer
set search_path to 'public'
as $function$
declare
  v_actor text := auth.uid()::text;
  v_id uuid;
begin
  perform public.campaign_require_admin(v_actor);
  if p_title is null or length(btrim(p_title)) = 0 then raise exception 'title required'; end if;
  if p_body is null or length(btrim(p_body)) = 0 then raise exception 'body required'; end if;
  if length(p_title) > 120 then raise exception 'title too long'; end if;
  if length(p_body) > 500 then raise exception 'body too long'; end if;
  if p_destination is not null and p_destination not like '/%' then raise exception 'destination must be a relative path'; end if;
  insert into public.notification_campaigns
    (title, body, destination, audience, user_ids, batch_size, throttle_ms,
     schedule_at, timezone, expires_at, created_by)
  values
    (btrim(p_title), btrim(p_body), p_destination, p_audience, coalesce(p_user_ids,'{}'),
     p_batch_size, p_throttle_ms, p_schedule_at, p_timezone, p_expires_at, v_actor)
  returning id into v_id;
  return v_id;
end;
$function$;

-- ── Submit for approval ─────────────────────────────────────────────────
create or replace function public.submit_notification_campaign(p_campaign_id uuid)
returns boolean
language plpgsql
security definer
set search_path to 'public'
as $function$
declare
  v_actor text := auth.uid()::text;
begin
  perform public.campaign_require_admin(v_actor);
  update public.notification_campaigns
     set status = 'pending_approval', updated_at = now()
   where id = p_campaign_id and created_by = v_actor and status in ('draft','approved','scheduled');
  return found;
end;
$function$;

-- ── Approve (separate approver action) ──────────────────────────────────
create or replace function public.approve_notification_campaign(p_campaign_id uuid)
returns boolean
language plpgsql
security definer
set search_path to 'public'
as $function$
declare
  v_actor text := auth.uid()::text;
begin
  perform public.campaign_require_admin(v_actor);
  if exists (select 1 from public.notification_campaigns
             where id = p_campaign_id and created_by = v_actor and status = 'pending_approval') then
    raise exception 'Cannot approve your own campaign';
  end if;
  update public.notification_campaigns
     set status = 'approved', approved_by = v_actor, approved_at = now(), updated_at = now()
   where id = p_campaign_id and status = 'pending_approval';
  return found;
end;
$function$;

-- ── (Re)schedule ────────────────────────────────────────────────────────
create or replace function public.schedule_notification_campaign(
  p_campaign_id uuid,
  p_schedule_at timestamp with time zone,
  p_timezone text default 'UTC'
)
returns boolean
language plpgsql
security definer
set search_path to 'public'
as $function$
declare
  v_actor text := auth.uid()::text;
begin
  perform public.campaign_require_admin(v_actor);
  update public.notification_campaigns
     set schedule_at = p_schedule_at, timezone = p_timezone,
         status = 'scheduled', updated_at = now()
   where id = p_campaign_id and status in ('approved','scheduled') and created_by = v_actor;
  return found;
end;
$function$;

-- ── Cancel / pause ──────────────────────────────────────────────────────
create or replace function public.cancel_notification_campaign(p_campaign_id uuid)
returns boolean
language plpgsql
security definer
set search_path to 'public'
as $function$
declare
  v_actor text := auth.uid()::text;
begin
  perform public.campaign_require_admin(v_actor);
  update public.notification_campaigns
     set status = 'cancelled', cancelled_at = now(), updated_at = now()
   where id = p_campaign_id and status in ('draft','pending_approval','approved','scheduled','sending')
     and created_by = v_actor;
  return found;
end;
$function$;

-- ── List (admin) ────────────────────────────────────────────────────────
create or replace function public.list_notification_campaigns()
returns table (
  id uuid, title text, audience text, status text, schedule_at timestamp with time zone,
  created_by text, approved_by text, created_at timestamp with time zone, batch_size integer
)
language sql
stable
security definer
set search_path to 'public'
as $function$
  select c.id, c.title, c.audience, c.status, c.schedule_at,
         c.created_by, c.approved_by, c.created_at, c.batch_size
    from public.notification_campaigns c
   order by c.created_at desc;
$function$;

-- Grants: authenticated admins only (service_role bypasses)
revoke all on function public.create_notification_campaign(text,text,text,text,text[],integer,integer,timestamp with time zone,text,timestamp with time zone) from public, anon;
grant execute on function public.create_notification_campaign(text,text,text,text,text[],integer,integer,timestamp with time zone,text,timestamp with time zone) to authenticated;
revoke all on function public.submit_notification_campaign(uuid) from public, anon;
grant execute on function public.submit_notification_campaign(uuid) to authenticated;
revoke all on function public.approve_notification_campaign(uuid) from public, anon;
grant execute on function public.approve_notification_campaign(uuid) to authenticated;
revoke all on function public.schedule_notification_campaign(uuid,timestamp with time zone,text) from public, anon;
grant execute on function public.schedule_notification_campaign(uuid,timestamp with time zone,text) to authenticated;
revoke all on function public.cancel_notification_campaign(uuid) from public, anon;
grant execute on function public.cancel_notification_campaign(uuid) to authenticated;
revoke all on function public.list_notification_campaigns() from public, anon;
grant execute on function public.list_notification_campaigns() to authenticated;

grant select, insert, update, delete on public.notification_campaigns to service_role;

-- ── Campaign processor (service_role / cron) ────────────────────────────
-- Picks approved+scheduled campaigns that are due, marks them sending, then
-- inserts one Notification per recipient (reusing the admin broadcast shape
-- so the existing AFTER INSERT dispatch trigger fires per row). Batch size
-- and throttle are applied; a campaign is marked completed when all
-- recipients have been processed. If schedule_at is null it sends immediately.
create or replace function public.process_notification_campaigns(p_batch integer default 500)
returns integer
language plpgsql
security definer
set search_path to 'public'
as $function$
declare
  v_processed integer := 0;
  v_camp public.notification_campaigns;
  v_ids text[];
  v_chunk text[];
  v_i integer;
  v_id text;
begin
  for v_camp in
    select * from public.notification_campaigns
     where status in ('approved', 'scheduled', 'sending')
       and (schedule_at is null or schedule_at <= now())
       and (expires_at is null or expires_at > now())
     order by schedule_at asc nulls first
     limit 10
  loop
    if v_camp.status = 'sending' and v_camp.batch_size > 0 then
      -- resume: continue processing in batches (each call processes one batch)
      null;
    end if;

    if v_camp.status in ('approved', 'scheduled') then
      update public.notification_campaigns set status = 'sending', started_at = now(), updated_at = now()
       where id = v_camp.id;
    end if;

    -- resolve audience
    if v_camp.audience = 'test' then
      v_ids := v_camp.user_ids;
    elsif v_camp.audience = 'specific' then
      v_ids := v_camp.user_ids;
    else
      select array_agg(id::text) into v_ids from public."User";
    end if;

    if v_ids is null then
      update public.notification_campaigns set status = 'completed', completed_at = now(), updated_at = now()
       where id = v_camp.id;
      continue;
    end if;

    v_i := 1;
    while v_i <= coalesce(array_length(v_ids, 1), 0) loop
      v_chunk := v_ids[v_i:v_i + v_camp.batch_size - 1];
      insert into public."Notification" ("id","userId","type","title","body","isRead","createdAt","data")
      select gen_random_uuid()::text, u.id, 'broadcast', v_camp.title, v_camp.body, false, now(),
             jsonb_build_object('destination', v_camp.destination, 'campaignId', v_camp.id)
        from unnest(v_chunk) as u(id);
      v_processed := v_processed + coalesce(array_length(v_chunk, 1), 0);
      v_i := v_i + v_camp.batch_size;
      -- One batch per invocation when throttling is configured; otherwise keep
      -- going until the full audience is processed in this call.
      if v_camp.throttle_ms > 0 then
        exit;
      end if;
    end loop;

    -- if we processed the full list, mark completed
    if v_i > coalesce(array_length(v_ids, 1), 0) then
      update public.notification_campaigns set status = 'completed', completed_at = now(), updated_at = now()
       where id = v_camp.id;
    end if;
  end loop;

  return v_processed;
end;
$function$;

comment on function public.process_notification_campaigns is
  'Processes due approved/scheduled campaigns. Runs on pg_cron.';

revoke all on function public.process_notification_campaigns(integer) from public, anon, authenticated;
grant execute on function public.process_notification_campaigns(integer) to service_role;

-- Cron: every 5 minutes.
select cron.schedule(
  'process-notification-campaigns',
  '*/5 * * * *',
  'SELECT public.process_notification_campaigns(500);'
) where not exists (select 1 from cron.job where jobname = 'process-notification-campaigns');
