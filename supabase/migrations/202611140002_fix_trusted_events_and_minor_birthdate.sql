-- 202611140002 — Fix trusted event ingestion (record_events_batch_trusted)
--   and align minor classification with the app's convention.
--
-- Findings being fixed:
--   1. /api/events/batch → record_events_batch_trusted(jsonb, text) is the
--      LIVE ingestion path (service_role), but never enforced the privacy /
--      DPDP §9 gates that record_events_batch v4 (202611140001) gained:
--        - watch_progress was written unconditionally for any sessioned
--          viewer (no saveWatchHistory check, no minor check).
--        - interaction_events progress rows always carried the viewer id,
--          even when analytics consent was not granted (or the user is a
--          minor) — i.e. personalized telemetry for non-consenting users.
--   2. Minor detection must be STRICTLY `birthDate IS NOT NULL AND age(...)
--      < 18 years` — matching src/lib/minor-guard.ts — so legacy accounts
--      with a NULL birthDate are treated as adults (never age 0 / minor).
--
-- The patch ports the exact gates from record_events_batch v4:
--   - watch_progress: only when "saveWatchHistory" = true AND NOT minor.
--   - interaction_events progress: viewer_id stored ONLY when analytics
--     consent is granted AND NOT minor; otherwise the row is anonymous
--     (viewer_id NULL — analytics consumers coalesce NULL to 'anon').
--   - Anonymous beacons (p_viewer_id IS NULL) now record progress rows in
--     interaction_events as the original code comment required, instead of
--     being dropped entirely (watch_progress stays untouched — its
--     viewer_id column is NOT NULL).

CREATE OR REPLACE FUNCTION public.record_events_batch_trusted(
    p_events jsonb,
    p_viewer_id text
)
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $$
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
    v_save_history boolean;
    v_is_minor boolean;
    v_analytics_granted boolean;
begin
    if p_events is null or jsonb_typeof(p_events) <> 'array' then
        return 0;
    end if;

    -- p_viewer_id comes from the server-validated session identity.
    -- It can be NULL for anonymous beacon events (no session).
    -- We do NOT call auth.uid() — the caller (API route) has already
    -- resolved the identity via auth.getUser() and passes it explicitly.

    -- Resolve per-viewer privacy state ONCE per batch.
    -- Minor = strict birthDate check (legacy NULL birthDate ⇒ adult).
    -- Analytics consent = GRANTED row in user_consents for ANALYTICS.
    if p_viewer_id is not null then
        select u."saveWatchHistory",
               case when u."birthDate" is not null
                         and age(u."birthDate") < interval '18 years'
                    then true else false end,
               exists (
                   select 1 from public.user_consents c
                   where c.user_id = p_viewer_id
                     and c.purpose = 'ANALYTICS'
                     and c.status = 'GRANTED'
               )
        into v_save_history, v_is_minor, v_analytics_granted
        from public."User" u
        where u.id = p_viewer_id;
    end if;

    for ev in select * from jsonb_array_elements(p_events) loop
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
            if v_video is not null then
                -- Watch progress is a per-user preference and never allowed
                -- for minors (DPDP §9). watch_progress.viewer_id is NOT NULL,
                -- so anonymous beacons can never record it.
                if p_viewer_id is not null
                   and v_save_history is not false
                   and not coalesce(v_is_minor, false) then
                    insert into public.watch_progress (video_id, viewer_id, pct, updated_at, seconds_watched)
                    values (v_video, p_viewer_id, v_pct, now(), v_sec)
                    on conflict (video_id, viewer_id)
                    do update set pct = greatest(public.watch_progress.pct, excluded.pct),
                                  seconds_watched = public.watch_progress.seconds_watched + excluded.seconds_watched,
                                  updated_at = now();
                end if;
                -- Telemetry: always recorded, but anonymous unless analytics
                -- consent is granted and the viewer is not a minor.
                v_meta := jsonb_strip_nulls(jsonb_build_object(
                    'pct', v_pct,
                    'sec', v_sec,
                    'dur', case when (ev->'meta'->>'dur') ~ '^[0-9]+$'
                                then (ev->'meta'->>'dur')::integer end
                ));
                insert into public.interaction_events (viewer_id, event_type, video_id, meta)
                values (
                    case when p_viewer_id is not null
                              and v_analytics_granted
                              and not coalesce(v_is_minor, false)
                         then p_viewer_id else null end,
                    'progress', v_video, v_meta
                );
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

-- Re-assert grants (CREATE OR REPLACE preserves grants, but this mirrors the
-- original migration's explicit posture so the surface never drifts).
REVOKE ALL ON FUNCTION public.record_events_batch_trusted(jsonb, text) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.record_events_batch_trusted(jsonb, text) FROM anon;
REVOKE ALL ON FUNCTION public.record_events_batch_trusted(jsonb, text) FROM authenticated;
GRANT EXECUTE ON FUNCTION public.record_events_batch_trusted(jsonb, text) TO service_role;
GRANT EXECUTE ON FUNCTION public.record_events_batch_trusted(jsonb, text) TO postgres;
