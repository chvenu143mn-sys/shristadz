-- 202610120002_measurement_rpc_service_role_only.sql
-- Security audit 2026-10-11 — SEC-007.
--
-- Four SECURITY DEFINER write RPCs were granted to anon, authenticated with the
-- comment "rate-limited at the API layer". The API layer is not a boundary a
-- PostgREST client can be forced through, so every app-layer limit around them
-- was optional and the tables behind them were unbounded for the holder of the
-- public anon key:
--
--   join_waitlist        -> arbitrary third-party addresses injected into the
--                           marketing waitlist (only unique(email) bounded it)
--   record_search_miss   -> arbitrary query/result_count pairs polluting the
--                           concierge queue the team reads at
--                           apps/admin/src/app/api/search-misses
--   record_landing_test  -> unbounded landing_tests rows (no caller in the repo)
--   record_referral_visit-> unbounded referral_events rows
--
-- Same shape as the already-shipped fix for increment_views_batch
-- (202609160001_tier0_security_fixes.sql): move EXECUTE to service_role and
-- call the RPC from the server route that already carries the per-IP limit.
-- Function bodies are otherwise untouched and no RLS policy is weakened.
--
-- Matching code changes (all in this commit):
--   src/app/api/waitlist/route.ts   -> createAdminClient()  (still public: the
--                                      landing page waitlist signup is
--                                      unauthenticated and still works)
--   src/app/api/search/route.ts     -> createAdminClient() + explicit
--                                      p_viewer_id, because the 2-arg signature
--                                      derived the asker from auth.uid() and
--                                      the service-role client has none
--   src/app/api/referral/visit/     -> NEW server route; ReferralCapture.tsx no
--      route.ts                        longer talks to PostgREST from the browser
--   record_landing_test              -> no caller in the repo; service_role
--                                      only so it is still reachable if one is
--                                      added later
--
-- Apply via Supabase SQL editor / MCP. NOT safe for prisma db push.

-- ---------------------------------------------------------------------------
-- join_waitlist — landing-page signup, unauthenticated by design.
-- ---------------------------------------------------------------------------
revoke all on function public.join_waitlist(text, text, text) from public;
revoke all on function public.join_waitlist(text, text, text) from anon;
revoke all on function public.join_waitlist(text, text, text) from authenticated;
grant execute on function public.join_waitlist(text, text, text) to service_role;

-- ---------------------------------------------------------------------------
-- record_search_miss — attribution has to move from auth.uid() to an argument
-- once EXECUTE is service_role-only.
--
-- p_viewer_id has NO default on purpose: with one, DROP FUNCTION of the old
-- (text, integer) overload becomes an ambiguous-name resolution and errors out.
-- The 3-arg form is created first, then the anon-reachable 2-arg overload is
-- dropped, both inside this migration's transaction.
-- ---------------------------------------------------------------------------
create or replace function public.record_search_miss(
  p_query text,
  p_result_count integer,
  p_viewer_id text
)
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

  -- Service-role callers have no auth.uid(), so the asker is passed in by
  -- src/app/api/search/route.ts (null for an anonymous search).
  v_uid := nullif(btrim(coalesce(p_viewer_id, '')), '');

  insert into public.search_misses (query, user_id, result_count)
  values (btrim(p_query), v_uid, coalesce(p_result_count, 0));

  return jsonb_build_object('ok', true);
end;
$function$;

drop function if exists public.record_search_miss(text, integer);

revoke all on function public.record_search_miss(text, integer, text) from public;
revoke all on function public.record_search_miss(text, integer, text) from anon;
revoke all on function public.record_search_miss(text, integer, text) from authenticated;
grant execute on function public.record_search_miss(text, integer, text) to service_role;

-- ---------------------------------------------------------------------------
-- record_landing_test — no caller anywhere in src/ or apps/admin.
-- ---------------------------------------------------------------------------
revoke all on function public.record_landing_test(text, text, text, boolean, jsonb) from public;
revoke all on function public.record_landing_test(text, text, text, boolean, jsonb) from anon;
revoke all on function public.record_landing_test(text, text, text, boolean, jsonb) from authenticated;
grant execute on function public.record_landing_test(text, text, text, boolean, jsonb) to service_role;

-- ---------------------------------------------------------------------------
-- record_referral_visit — was called straight from the browser
-- (src/components/landing/ReferralCapture.tsx). Now behind
-- src/app/api/referral/visit.
-- ---------------------------------------------------------------------------
revoke all on function public.record_referral_visit(text) from public;
revoke all on function public.record_referral_visit(text) from anon;
revoke all on function public.record_referral_visit(text) from authenticated;
grant execute on function public.record_referral_visit(text) to service_role;

-- Rollback:
--   grant execute on function public.join_waitlist(text, text, text)
--     to anon, authenticated;
--   grant execute on function public.record_search_miss(text, integer)
--     to anon, authenticated;
--   grant execute on function public.record_landing_test(text, text, text, boolean, jsonb)
--     to anon, authenticated;
--   grant execute on function public.record_referral_visit(text)
--     to anon, authenticated;
--   and revert src/app/api/waitlist/route.ts, src/app/api/search/route.ts and
--   src/components/landing/ReferralCapture.tsx to the anon-key client.
--   Note: the anon-reachable record_search_miss(text, integer) overload was
--   dropped above; recreate it from
--   supabase/migrations/202608230001_intent_graph_measurement.sql:190-217
--   (it reads the asker from auth.uid()) before granting it back.