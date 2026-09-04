-- Scaling Trigger Dashboard: metrics snapshots every 5 minutes + threshold
-- alerts through ALERT_WEBHOOK_URL (Discord/Slack).
-- Answers "how do I know when I need Kafka/replicas/sharding" with MEASURED
-- numbers hitting thresholds — before the app breaks, not after.
--
-- Apply via Supabase SQL editor. NOT safe for `prisma db push`.

-- 1. Snapshot table (30-day retention)
create table if not exists public.metrics_snapshot (
  id bigint generated always as identity primary key,
  captured_at timestamptz not null default now(),
  writes_per_sec  numeric,   -- interaction_events inserts / 300s window
  reads_per_sec   numeric,   -- pg_stat_database tup_fetched delta / 300
  xact_per_sec    numeric,   -- pg_stat_database xact_commit delta / 300
  cache_hit_ratio numeric,   -- pg_stat_database blks_hit/(blks_hit+blks_read)
  queue_backlog   bigint,    -- push_delivery_queue status='pending'
  video_count     bigint,
  user_count      bigint,
  db_active_conns int
);
alter table public.metrics_snapshot enable row level security;
-- No INSERT/SELECT policies: only SECURITY DEFINER snapshot fn + service-role read.

create index if not exists idx_metrics_snapshot_captured on public.metrics_snapshot (captured_at desc);

-- 2. State table for delta computation (pg_stat counters are cumulative)
create table if not exists public.metrics_state (
  key text primary key,
  value numeric not null,
  updated_at timestamptz not null default now()
);
alter table public.metrics_state enable row level security;

-- 3. Snapshot function: reads live Postgres internals, zero app instrumentation
create or replace function public.snapshot_metrics()
returns void
language plpgsql
security definer
set search_path to 'public', 'pg_temp'
as $fn$
declare
  v_events_5m   bigint;
  v_tup_fetched numeric;
  v_xact_commit numeric;
  v_blks_hit    numeric;
  v_blks_read   numeric;
  v_prev_fetched numeric;
  v_prev_commit numeric;
  v_prev_time   timestamptz;
  v_elapsed     numeric;
  v_queue       bigint;
  v_videos      bigint;
  v_users       bigint;
  v_conns       int;
begin
  -- engagement writes in last 5 min
  select count(*) into v_events_5m
  from public.interaction_events
  where created_at > now() - interval '5 minutes';

  -- database counters (cumulative since stats reset)
  select tup_fetched, xact_commit, blks_hit, blks_read
    into v_tup_fetched, v_xact_commit, v_blks_hit, v_blks_read
  from pg_stat_database where datname = current_database();

  select value into v_prev_fetched from public.metrics_state where key='tup_fetched';
  select value into v_prev_commit  from public.metrics_state where key='xact_commit';
  select updated_at into v_prev_time from public.metrics_state where key='xact_commit';

  v_elapsed := extract(epoch from (now() - coalesce(v_prev_time, now() - interval '5 minutes')));

  -- queue backlog
  select count(*) into v_queue from public.push_delivery_queue where status = 'pending';

  -- counts
  select count(*) into v_videos from public."Video" where status <> 'DELETED';
  select count(*) into v_users from public."User";
  select count(*) into v_conns from pg_stat_activity where state = 'active';

  insert into public.metrics_snapshot
    (writes_per_sec, reads_per_sec, xact_per_sec, cache_hit_ratio,
     queue_backlog, video_count, user_count, db_active_conns)
  values (
    round(v_events_5m::numeric / 300, 3),
    case when v_prev_fetched is not null and v_elapsed > 0
         then round((v_tup_fetched - v_prev_fetched) / v_elapsed, 1)
         else null end,
    case when v_prev_commit is not null and v_elapsed > 0
         then round((v_xact_commit - v_prev_commit) / v_elapsed, 1)
         else null end,
    case when (v_blks_hit + v_blks_read) > 0
         then round(v_blks_hit / (v_blks_hit + v_blks_read), 4)
         else null end,
    v_queue, v_videos, v_users, v_conns
  );

  -- update state for next delta
  insert into public.metrics_state (key, value, updated_at) values ('tup_fetched', v_tup_fetched, now())
    on conflict (key) do update set value = excluded.value, updated_at = excluded.updated_at;
  insert into public.metrics_state (key, value, updated_at) values ('xact_commit', v_xact_commit, now())
    on conflict (key) do update set value = excluded.value, updated_at = excluded.updated_at;

  -- 30-day retention
  delete from public.metrics_snapshot where captured_at < now() - interval '30 days';
end;
$fn$;

-- 4. Threshold alerts: fires webhook when measured numbers cross trigger lines
create or replace function public.check_scaling_thresholds()
returns void
language plpgsql
security definer
set search_path to 'public', 'pg_temp'
as $fn$
declare
  snap public.metrics_snapshot%rowtype;
  v_webhook text;
  v_alerts  text := '';
  v_conns_max int := 60;  -- Supabase default tier
begin
  select * into snap from public.metrics_snapshot order by captured_at desc limit 1;
  if not found then return; end if;

  select "value" into v_webhook from public.app_setting where key = 'alert_webhook_url';
  if v_webhook is null then return; end if;

  -- The Part-5 triggers from the audit, expressed as SQL
  if snap.queue_backlog > 1000 then
    v_alerts := v_alerts || format('⚠️ **Queue backlog %s rows** (>1000) — notification aggregation needed (GF-04)' || chr(10), snap.queue_backlog);
  end if;
  if snap.db_active_conns > (v_conns_max * 0.8) then
    v_alerts := v_alerts || format('⚠️ **DB connections %s/%s** (>80%%) — add pooler / read replica' || chr(10), snap.db_active_conns, v_conns_max);
  end if;
  if snap.writes_per_sec > 100 then
    v_alerts := v_alerts || format('⚠️ **Writes/sec %s** (>100 sustained) — engagement table partitioning soon (GF-22)' || chr(10), snap.writes_per_sec);
  end if;
  if snap.video_count > 50000 then
    v_alerts := v_alerts || format('⚠️ **Videos %s** (>50K) — pg_trgm search index + windowed trending (GF-05b/GF-10)' || chr(10), snap.video_count);
  end if;
  if snap.user_count > 100000 then
    v_alerts := v_alerts || format('⚠️ **Users %s** (>100K) — following-feed precompute + notification decouple (GF-02/09)' || chr(10), snap.user_count);
  end if;
  if snap.cache_hit_ratio is not null and snap.cache_hit_ratio < 0.80 then
    v_alerts := v_alerts || format('⚠️ **DB buffer hit %s%%** (<80%%) — check hot queries / add indexes' || chr(10), round(snap.cache_hit_ratio * 100, 1));
  end if;

  if v_alerts = '' then return; end if;

  -- Fire webhook (pg_net async, non-blocking)
  perform net.http_post(
    url := v_webhook,
    headers := jsonb_build_object('Content-Type', 'application/json'),
    body := jsonb_build_object(
      'content', '🔥 **Getnayi Scaling Alert**' || chr(10) || v_alerts || chr(10) || '_Auto-check every 5 min. Thresholds from system-design audit._',
      'username', 'Getnayi Metrics'
    ),
    timeout_milliseconds := 3000
  );
end;
$fn$;

-- 5. Schedules (pg_cron already in use for push queue)
select cron.schedule('metrics-snapshot', '*/5 * * * *', $$select public.snapshot_metrics();$$);
select cron.schedule('metrics-threshold-check', '*/5 * * * *', $$select public.check_scaling_thresholds();$$);

-- alert_webhook_url in app_setting (set once via dashboard; value comes from env)
insert into public.app_setting (key, value, updated_at)
values ('alert_webhook_url', coalesce(
  (select "value" from public.app_setting where key = 'alert_webhook_url'),
  'SET_ME_VIA_DASHBOARD'
), now())
on conflict (key) do nothing;
