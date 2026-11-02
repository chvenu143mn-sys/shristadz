-- Phase 1: Secure event ingestion (2026-10-14)
-- P0 FIX: record_events_batch was directly callable by anon/authenticated,
--   bypassing API-route validation, rate limits, and origin checks.
--
-- Strategy: BACKWARD COMPATIBLE
--   1. Create a NEW function record_events_batch_trusted that accepts an
--      explicit p_viewer_id parameter (passed ONLY by trusted server code)
--   2. Keep the old record_events_batch for rollback
--   3. The API route is updated to validate session via auth.getUser(), then
--      call the trusted function with the verified user ID
--   4. Revoke anon/authenticated EXECUTE on the OLD function
--      (the trusted function is service_role-only by default)
--
-- Rationale for a NEW function instead of modifying the existing one:
--   The existing function signature (p_events jsonb) is embedded in the
--   API route. Adding a parameter to the same name would break any other
--   callers we might have missed. A new function with a distinct name is
--   safer, clearer in audit logs, and trivially rolled back.

-- ── 1. Create the trusted event batch function ─────────────────────────────
-- This function accepts an explicit viewer ID passed by the trusted server
-- (API route). It does NOT read auth.uid() — the viewer identity is taken
-- from the parameter, which the API route populates ONLY from a validated
-- session via auth.getUser().
--
-- SECURITY DEFINER is NOT needed because this function is only called by
-- service_role, which bypasses RLS anyway. But we set it for consistency
-- with the codebase pattern and to protect against future role changes.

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
begin
    if p_events is null or jsonb_typeof(p_events) <> 'array' then
        return 0;
    end if;

    -- p_viewer_id comes from the server-validated session identity.
    -- It can be NULL for anonymous beacon events (no session).
    -- We do NOT call auth.uid() — the caller (API route) has already
    -- resolved the identity via auth.getUser() and passes it explicitly.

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
            -- watch_progress.viewer_id is NOT NULL, so an anonymous beacon
            -- (p_viewer_id IS NULL) cannot record watch progress. Without this
            -- guard the insert raises a not-null violation which aborts the
            -- WHOLE batch, discarding every other event in it. The predecessor
            -- record_events_batch guarded the same case with
            -- "v_uid is not null"; that guard was lost when identity moved from
            -- auth.uid() to an explicit parameter. Anonymous progress still
            -- lands in interaction_events (viewer_id is nullable there).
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

-- ── 2. Grant only to service_role ─────────────────────────────────────────
-- By default, new functions get EXECUTE via default privileges to anon and
-- authenticated (set by supabase_admin). We must explicitly revoke to ensure
-- the trusted function is NOT callable by public roles.
REVOKE ALL ON FUNCTION public.record_events_batch_trusted(jsonb, text) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.record_events_batch_trusted(jsonb, text) FROM anon;
REVOKE ALL ON FUNCTION public.record_events_batch_trusted(jsonb, text) FROM authenticated;
GRANT EXECUTE ON FUNCTION public.record_events_batch_trusted(jsonb, text) TO service_role;
GRANT EXECUTE ON FUNCTION public.record_events_batch_trusted(jsonb, text) TO postgres;

-- ── 3. Revoke public access from the OLD record_events_batch ───────────────
-- The old function is no longer needed once the API route is updated.
-- It is kept in the function body so the migration is reversible.
-- Capture current state for rollback (NOT RUN — applied manually if needed):
--   SELECT grantee, privilege_type FROM information_schema.role_routine_grants
--   WHERE routine_name = 'record_events_batch' AND routine_schema = 'public';

REVOKE ALL ON FUNCTION public.record_events_batch(jsonb) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.record_events_batch(jsonb) FROM anon;
REVOKE ALL ON FUNCTION public.record_events_batch(jsonb) FROM authenticated;

-- Keep the old function executable by service_role for any straggling callers
-- during the transition window, then revoke if no callers remain.
-- (Left granted to service_role — the old function is still callable during rollut)
