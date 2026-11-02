-- ROLLBACK for 202610140001_secure_event_ingestion.sql
-- NOT APPLIED — for staging rollback testing only

-- Step 1: Drop the trusted function
DROP FUNCTION IF EXISTS public.record_events_batch_trusted(jsonb, text);

-- Step 2: Restore anon/authenticated EXECUTE on the original function
-- The original grants were:
--   anon: EXECUTE
--   authenticated: EXECUTE
--   postgres: EXECUTE
--   service_role: EXECUTE
GRANT EXECUTE ON FUNCTION public.record_events_batch(jsonb) TO PUBLIC;
GRANT EXECUTE ON FUNCTION public.record_events_batch(jsonb) TO anon;
GRANT EXECUTE ON FUNCTION public.record_events_batch(jsonb) TO authenticated;
GRANT EXECUTE ON FUNCTION public.record_events_batch(jsonb) TO service_role;

-- Step 3: Rollback the code change in src/app/api/events/batch/route.ts
--   - Replace admin.rpc("record_events_batch_trusted", ...) with createClient().rpc("record_events_batch", ...)
--   (See git diff for exact rollback)
