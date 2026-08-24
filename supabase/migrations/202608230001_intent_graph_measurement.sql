-- Intent graph + measurement foundation (war-room Parts 15, 18, 21, 23, 24, 25).
-- Persists what was previously console.log'd: product opens, store clicks, watch
-- progress, shares. Adds waitlist (landing experiments 1-2), search-miss capture
-- (concierge discovery), and landing test responses.
--
-- Apply via Supabase SQL editor / supabase MCP. NOT safe for `prisma db push`
-- drop prompts: these tables are unmodeled (like webhook_events).

-- 1. interaction_events: append-only intent ledger (the moat, Part 23).
create table if not exists public.interaction_events (
  id bigint generated always as identity primary key,
  viewer_id text,
  event_type text not null check (event_type = any (array[
    'view','like','save','share','comment','follow','product_open','store_click','referral_visit'
  ])),
  video_id text,
  product_link_id text,
  target_id text,
  ref_code text,
  meta jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);
create index if not exists idx_interaction_events_video on public.interaction_events (video_id, created_at desc);
create index if not exists idx_interaction_events_product on public.interaction_events (product_link_id, created_at desc);
create index if not exists idx_interaction_events_type on public.interaction_events (event_type, created_at desc);
create index if not exists idx_interaction_events_viewer on public.interaction_events (viewer_id, created_at desc);
create index if not exists idx_interaction_events_ref on public.interaction_events (ref_code, created_at desc);

alter table public.interaction_events enable row level security;
drop policy if exists interaction_events_deny_public on public.interaction_events;
create policy interaction_events_deny_public on public.interaction_events
  for all using (false) with check (false);

-- 2. watch_progress: one row per (video, viewer) holding max watch percentage.
create table if not exists public.watch_progress (
  video_id text not null,
  viewer_id text not null,
  pct integer not null default 0 check (pct between 0 and 100),
  updated_at timestamptz not null default now(),
  primary key (video_id, viewer_id)
);
create index if not exists idx_watch_progress_video on public.watch_progress (video_id);

alter table public.watch_progress enable row level security;
drop policy if exists watch_progress_deny_public on public.watch_progress;
create policy watch_progress_deny_public on public.watch_progress
  for all using (false) with check (false);

-- 3. waitlist: landing page signups (Part 13 Day-1, Part 21 Experiments 1-2).
create table if not exists public.waitlist (
  id bigint generated always as identity primary key,
  email text not null,
  source text,
  variant text,
  follow_up_answer boolean,
  created_at timestamptz not null default now(),
  unique (email)
);

alter table public.waitlist enable row level security;
drop policy if exists waitlist_deny_public on public.waitlist;
create policy waitlist_deny_public on public.waitlist
  for all using (false) with check (false);

-- 4. search_misses: concierge discovery queue (Part 13: answer every query <24h).
create table if not exists public.search_misses (
  id bigint generated always as identity primary key,
  query text not null,
  user_id text,
  result_count integer not null default 0,
  resolved_at timestamptz,
  created_at timestamptz not null default now()
);
create index if not exists idx_search_misses_unresolved on public.search_misses (created_at desc) where resolved_at is null;

alter table public.search_misses enable row level security;
drop policy if exists search_misses_deny_public on public.search_misses;
create policy search_misses_deny_public on public.search_misses
  for all using (false) with check (false);

-- 5. landing_tests: 5-second comprehension + A/B responses (Part 21 Experiment 1).
create table if not exists public.landing_tests (
  id bigint generated always as identity primary key,
  test_type text not null check (test_type = any (array['five_second','headline_ab','follow_up'])),
  variant text,
  answer text,
  is_correct boolean,
  meta jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

alter table public.landing_tests enable row level security;
drop policy if exists landing_tests_deny_public on public.landing_tests;
create policy landing_tests_deny_public on public.landing_tests
  for all using (false) with check (false);

-- 6. record_events_batch: security-definer write path for the events beacon.
--    Validates shape server-side; the API route rate-limits callers.
create or replace function public.record_events_batch(p_events jsonb)
returns integer
language plpgsql
security definer
set search_path to 'public', 'pg_temp'
as $function$
declare
  v_uid text;
  v_count integer := 0;
  ev jsonb;
  v_type text;
  v_video text;
  v_product text;
  v_target text;
  v_ref text;
  v_pct integer;
begin
  if p_events is null or jsonb_typeof(p_events) <> 'array' then
    return 0;
  end if;

  begin
    v_uid := auth.uid()::text;
  exception when others then
    v_uid := null;
  end;

  for ev in select * from jsonb_array_elements(p_events) loop
    v_type := nullif(ev->>'type', '');
    if v_type is null or v_type not in (
      'view','like','save','share','comment','follow','product_open','store_click','referral_visit','progress'
    ) then
      continue;
    end if;

    v_video := nullif(ev->>'videoId', '');
    v_product := nullif(ev->>'productLinkId', '');
    v_target := nullif(ev->>'targetId', '');
    v_ref := nullif(ev->>'refCode', '');

    if v_type = 'progress' then
      v_pct := coalesce((ev->'meta'->>'pct')::integer, 0);
      v_pct := greatest(0, least(100, v_pct));
      if v_video is not null and v_uid is not null then
        insert into public.watch_progress (video_id, viewer_id, pct, updated_at)
        values (v_video, v_uid, v_pct, now())
        on conflict (video_id, viewer_id)
        do update set pct = greatest(public.watch_progress.pct, excluded.pct),
                      updated_at = now();
      end if;
      continue;
    end if;

    insert into public.interaction_events
      (viewer_id, event_type, video_id, product_link_id, target_id, ref_code, meta)
    values
      (v_uid, v_type, v_video, v_product, v_target, v_ref, coalesce(ev->'meta', '{}'::jsonb));
    v_count := v_count + 1;
  end loop;

  return v_count;
end;
$function$;

revoke all on function public.record_events_batch(jsonb) from public;
grant execute on function public.record_events_batch(jsonb) to anon, authenticated, service_role;

-- 7. join_waitlist: landing page signup (rate-limited at the API layer).
create or replace function public.join_waitlist(p_email text, p_source text default null, p_variant text default null)
returns jsonb
language plpgsql
security definer
set search_path to 'public', 'pg_temp'
as $function$
begin
  if p_email is null or p_email !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' then
    raise exception 'Invalid email';
  end if;

  insert into public.waitlist (email, source, variant)
  values (lower(btrim(p_email)), nullif(p_source, ''), nullif(p_variant, ''))
  on conflict (email) do nothing;

  return jsonb_build_object('ok', true);
end;
$function$;

revoke all on function public.join_waitlist(text, text, text) from public;
grant execute on function public.join_waitlist(text, text, text) to anon, authenticated, service_role;

-- 8. record_search_miss: concierge discovery capture.
create or replace function public.record_search_miss(p_query text, p_result_count integer default 0)
returns jsonb
language plpgsql
security definer
set search_path to 'public', 'pg_temp'
as $function$
declare
  v_uid text;
begin
  if p_query is null or length(btrim(p_query)) < 2 then
    return jsonb_build_object('ok', false);
  end if;

  begin
    v_uid := auth.uid()::text;
  exception when others then
    v_uid := null;
  end;

  insert into public.search_misses (query, user_id, result_count)
  values (btrim(p_query), v_uid, coalesce(p_result_count, 0));

  return jsonb_build_object('ok', true);
end;
$function$;

revoke all on function public.record_search_miss(text, integer) from public;
grant execute on function public.record_search_miss(text, integer) to anon, authenticated, service_role;

-- 9. record_landing_test: 5-second test / A/B responses.
create or replace function public.record_landing_test(
  p_test_type text,
  p_variant text default null,
  p_answer text default null,
  p_is_correct boolean default null,
  p_meta jsonb default '{}'::jsonb
)
returns jsonb
language plpgsql
security definer
set search_path to 'public', 'pg_temp'
as $function$
begin
  if p_test_type is null or p_test_type not in ('five_second','headline_ab','follow_up') then
    raise exception 'Invalid test type';
  end if;

  insert into public.landing_tests (test_type, variant, answer, is_correct, meta)
  values (p_test_type, nullif(p_variant, ''), nullif(p_answer, ''), p_is_correct, coalesce(p_meta, '{}'::jsonb));

  return jsonb_build_object('ok', true);
end;
$function$;

revoke all on function public.record_landing_test(text, text, text, boolean, jsonb) from public;
grant execute on function public.record_landing_test(text, text, text, boolean, jsonb) to anon, authenticated, service_role;

-- 10. Weekly social proof helper: distinct viewers in the last 7 days (Part 24
--     retention + women-consumer social-proof cues).
create or replace function public.get_video_social_proof(p_video_id text)
returns jsonb
language sql
security definer
stable
set search_path to 'public', 'pg_temp'
as $$
  select jsonb_build_object(
    'weeklyViewers', (
      select count(distinct coalesce(viewer_id, 'anon'))
      from public.interaction_events
      where video_id = p_video_id and event_type = 'view'
        and created_at > now() - interval '7 days'
    ),
    'weeklyShares', (
      select count(*)
      from public.interaction_events
      where video_id = p_video_id and event_type = 'share'
        and created_at > now() - interval '7 days'
    ),
    'weeklyStoreClicks', (
      select count(*)
      from public.interaction_events ie
      where ie.video_id = p_video_id and ie.event_type = 'store_click'
        and ie.created_at > now() - interval '7 days'
    )
  );
$$;

revoke all on function public.get_video_social_proof(text) from public;
grant execute on function public.get_video_social_proof(text) to anon, authenticated, service_role;
