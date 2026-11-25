-- Storage-layer bounds for first-party event ingestion. The API route already
-- caps batches at 30, but a new caller or a replayed body must not be able to
-- feed unbounded work to the definer RPC. Essential product events (view,
-- progress, store_click) are deliberately NOT consent-gated here: gating them
-- would silently collapse watch counts and creator analytics. Client-side
-- consent gating remains in src/services/analytics.ts.

create or replace function public.record_events_batch_trusted(
    p_events jsonb,
    p_viewer_id text
)
returns integer
language plpgsql
security definer
set search_path to 'public', 'pg_temp'
as $$
declare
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
    if jsonb_array_length(p_events) > 200 then
        return 0;
    end if;

    for ev in select * from jsonb_array_elements(p_events) loop
        if pg_column_size(ev) > 2048 then
            continue;
        end if;
        v_type := nullif(ev->>'type', '');
        if v_type is null or v_type not in (
            'view','like','save','share','comment','follow','product_open','store_click',
            'referral_visit','progress','profile_visit','product_impression','coupon_copy'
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
            v_sec := case when (ev->'meta'->>'sec') ~ '^[0-9]+$'
                          then (ev->'meta'->>'sec')::integer else 0 end;
            v_sec := greatest(0, least(15, v_sec));
            if v_video is not null and p_viewer_id is not null then
                insert into public.watch_progress (video_id, viewer_id, pct, updated_at, seconds_watched)
                values (v_video, p_viewer_id, v_pct, now(), v_sec)
                on conflict (video_id, viewer_id)
                do update set pct = greatest(public.watch_progress.pct, excluded.pct),
                              seconds_watched = public.watch_progress.seconds_watched + excluded.seconds_watched,
                              updated_at = now();
                v_meta := jsonb_strip_nulls(jsonb_build_object(
                    'pct', v_pct,
                    'sec', v_sec,
                    'dur', case when (ev->'meta'->>'dur') ~ '^[0-9]+$'
                                then (ev->'meta'->>'dur')::integer end
                ));
                insert into public.interaction_events (viewer_id, event_type, video_id, meta)
                values (p_viewer_id, 'progress', v_video, v_meta);
                v_count := v_count + 1;
            end if;
            continue;
        end if;

        insert into public.interaction_events
            (viewer_id, event_type, video_id, product_link_id, target_id, ref_code, meta)
        values
            (p_viewer_id, v_type, v_video, v_product, v_target, v_ref, coalesce(ev->'meta', '{}'::jsonb));
        v_count := v_count + 1;
    end loop;

    return v_count;
end;
$$;

revoke all on function public.record_events_batch_trusted(jsonb, text) from public;
grant execute on function public.record_events_batch_trusted(jsonb, text) to service_role;
