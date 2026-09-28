-- Creator analytics expansion (1/2): tracking foundations.
--   * watch_progress gains seconds_watched (cumulative per viewer/video,
--     capped per heartbeat — O(1) all-time totals for drilldowns).
--   * interaction_events accepts 'progress' (heartbeat ledger — windowed watch
--     time/completion come from these timestamped rows), 'profile_visit',
--     'product_impression'.
--   * record_events_batch v2: allowlist + per-heartbeat sec clamp (0..15).
--   * store_click trigger wires the dead ProductLink.clickCount counter via the
--     existing record_product_click() (single source of truth).
-- Hand-authored; applied via Supabase SQL editor / MCP. Never ORM-pushed.

-- 1. Cumulative watch seconds (all-time per video/viewer).
alter table public.watch_progress
  add column if not exists seconds_watched integer not null default 0;

-- 2. New event types. Constraint name is the auto-name of the inline check.
alter table public.interaction_events
  drop constraint if exists interaction_events_event_type_check;
alter table public.interaction_events
  add constraint interaction_events_event_type_check check (event_type = any (array[
    'view','like','save','share','comment','follow','product_open','store_click',
    'referral_visit','progress','profile_visit','product_impression'
  ]));

-- 3. profile_visit lookups (target_id had no index before).
create index if not exists idx_interaction_events_profile_visit
  on public.interaction_events (target_id, created_at desc)
  where event_type = 'profile_visit';

-- 4. record_events_batch v2 — same contract, progress now ALSO writes a
--    timestamped ledger row (watch time + windowed completion source) and
--    accumulates seconds_watched. pct path unchanged (greatest-upsert).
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
  v_sec integer;
  v_meta jsonb;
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
      'view','like','save','share','comment','follow','product_open','store_click',
      'referral_visit','progress','profile_visit','product_impression'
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
      -- Client-controlled: digits only, then clamp. One heartbeat credits at
      -- most 15s so alternating senders cannot inflate watch past real time.
      v_sec := case when (ev->'meta'->>'sec') ~ '^[0-9]+$'
                    then (ev->'meta'->>'sec')::integer else 0 end;
      v_sec := greatest(0, least(15, v_sec));
      if v_video is not null and v_uid is not null then
        insert into public.watch_progress (video_id, viewer_id, pct, updated_at, seconds_watched)
        values (v_video, v_uid, v_pct, now(), v_sec)
        on conflict (video_id, viewer_id)
        do update set pct = greatest(public.watch_progress.pct, excluded.pct),
                      seconds_watched = public.watch_progress.seconds_watched + excluded.seconds_watched,
                      updated_at = now();
        -- Sanitized meta only: analytics casts pct/sec/dur, so client-supplied
        -- garbage must never reach the stored row.
        v_meta := jsonb_strip_nulls(jsonb_build_object(
          'pct', v_pct,
          'sec', v_sec,
          'dur', case when (ev->'meta'->>'dur') ~ '^[0-9]+$'
                      then (ev->'meta'->>'dur')::integer end
        ));
        insert into public.interaction_events (viewer_id, event_type, video_id, meta)
        values (v_uid, 'progress', v_video, v_meta);
        v_count := v_count + 1;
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

-- 5. store_click -> authoritative outbound click counters (the long-dead
--    record_product_click finally gets exactly one caller: this trigger).
create or replace function public.on_store_click_increment()
returns trigger
language plpgsql
security definer
set search_path to 'public', 'pg_temp'
as $function$
begin
  if new.event_type = 'store_click' and new.product_link_id is not null then
    perform public.record_product_click(new.product_link_id);
  end if;
  return new;
end;
$function$;

drop trigger if exists trg_interaction_store_click on public.interaction_events;
create trigger trg_interaction_store_click
  after insert on public.interaction_events
  for each row
  execute function public.on_store_click_increment();
