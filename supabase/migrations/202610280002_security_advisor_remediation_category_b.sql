-- Security Advisor remediation, part 2 (2026-10-28)
--
-- Revokes anon EXECUTE from authenticated-only user-action RPCs (Category B).
-- Every function below is called from an API route or server action that gates
-- on requireAuth()/getCurrentUser()/auth.getUser() and returns 401 for guests,
-- so anon never legitimately calls them. authenticated + service_role are kept.
--
-- Signatures are resolved from pg_get_function_identity_arguments so this stays
-- correct even if an overload is added later.

DO $$
DECLARE fn text; sig text;
BEGIN
  FOREACH fn IN ARRAY ARRAY[
    'assign_tags_to_video','block_user','complete_my_onboarding','delete_comment',
    'get_blocked_user_ids','get_my_blocked_users','get_my_watch_history',
    'get_saved_videos','is_user_blocked','publish_video','save_my_creator_profile',
    'set_my_onboarding_step','unblock_user','update_my_login_meta'
  ] LOOP
    SELECT pg_get_function_identity_arguments(p.oid) INTO sig
      FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
     WHERE n.nspname = 'public' AND p.proname = fn AND p.prokind = 'f';
    IF sig IS NULL THEN
      RAISE NOTICE 'skipping %: not found in public', fn;
      CONTINUE;
    END IF;
    EXECUTE format('REVOKE EXECUTE ON FUNCTION public.%I(%s) FROM PUBLIC, anon', fn, sig);
  END LOOP;
END $$;
