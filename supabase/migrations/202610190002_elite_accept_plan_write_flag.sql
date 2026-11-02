-- ============================================================================
-- 202610190002_elite_accept_plan_write_flag.sql
--
-- Second half of the Elite fix. 202610190001 corrected a `uuid = text`
-- comparison that made every Elite decision fail with SQLSTATE 42883. Once that
-- was fixed, accepting an offer failed differently:
--
--     P0001: plan fields are protected
--
-- Cause: protect_user_plan() only permits a change to the plan columns when
-- auth.role() = 'service_role'. accept_elite_offer() is granted to
-- `authenticated` and MUST run in the user's session, because it authorises the
-- caller with auth.uid() before switching the plan. So the one code path that
-- is supposed to end a paid plan could never write it.
--
-- Why not check current_user inside the trigger instead: protect_user_plan is
-- itself SECURITY DEFINER (owned by postgres), so current_user is 'postgres'
-- for EVERY caller, including a direct PostgREST UPDATE. That check would
-- disable the protection entirely.
--
-- The fix is an explicit, transaction-scoped handshake:
--   * accept_elite_offer() sets `app.plan_write_ok = '1'` (is_local = true, so
--     it dies with the transaction) immediately around its apply_plan_event call
--     and clears it again.
--   * protect_user_plan() permits the write when that flag is set, in addition
--     to the existing service_role path.
--
-- The invariant that apply_plan_event is the only plan writer is preserved: no
-- role has EXECUTE on apply_plan_event except postgres and service_role, and no
-- client-facing RPC other than accept_elite_offer sets the flag. A user cannot
-- set a GUC through PostgREST.
--
-- Idempotent: safe to re-run.
-- ============================================================================

-- ---------------------------------------------------------------------------
-- 1. accept_elite_offer — raise the flag around the plan write.
-- ---------------------------------------------------------------------------
create or replace function public.accept_elite_offer(p_id text)
returns jsonb
language plpgsql
security definer
set search_path to 'public', 'pg_temp'
as $$
declare
  v_uid  text := (select auth.uid()::text);
  v_row  public."EliteGrant"%rowtype;
  v_id   uuid;
begin
  if v_uid is null then raise exception 'not authenticated'; end if;

  begin
    v_id := p_id::uuid;
  exception when invalid_text_representation then
    raise exception 'no Elite offer to accept';
  end;

  select * into v_row from public."EliteGrant"
   where id = v_id and "userId" = v_uid and state = 'OFFERED' for update;
  if not found then raise exception 'no Elite offer to accept'; end if;
  if v_row."validUntil" is null or v_row."validUntil" <= now() then
    raise exception 'this offer has expired';
  end if;

  -- Authorise exactly one plan write, for this transaction only. Scoped as
  -- tightly as possible so no other statement in the session inherits it.
  perform set_config('app.plan_write_ok', '1', true);

  perform public.apply_plan_event(
    p_user_id   => v_uid,
    p_event     => 'MANUAL_GRANT',
    p_to_plan   => 'ELITE',
    p_to_status => 'ACTIVE',
    p_reason    => 'elite offer accepted; ' || coalesce(v_row."priorPlan", 'FREE') || ' surrendered',
    p_actor     => 'creator:' || v_uid,
    p_meta      => jsonb_build_object('grantId', v_id, 'priorPlan', v_row."priorPlan"),
    p_renews_at => v_row."validUntil"
  );

  perform set_config('app.plan_write_ok', '0', true);

  update public."EliteGrant"
     set state = 'ACTIVE', "decidedAt" = now(), "decisionBy" = v_uid
   where id = v_id;

  return jsonb_build_object('ok', true, 'status', 'ACTIVE', 'validUntil', v_row."validUntil");
end;
$$;

revoke all on function public.accept_elite_offer(text) from public, anon, authenticated;
grant execute on function public.accept_elite_offer(text) to authenticated;

-- ---------------------------------------------------------------------------
-- 2. protect_user_plan — honour the flag, keep every existing rule.
-- ---------------------------------------------------------------------------
create or replace function public.protect_user_plan()
returns trigger
language plpgsql
security definer
set search_path to 'public', 'pg_temp'
as $$
begin
  if auth.role() <> 'service_role'
     and coalesce(current_setting('app.plan_write_ok', true), '0') <> '1'
     and (
       new.plan is distinct from old.plan
    or new."planStatus" is distinct from old."planStatus"
    or new."planStartedAt" is distinct from old."planStartedAt"
    or new."planRenewsAt" is distinct from old."planRenewsAt"
    or new."planRef" is distinct from old."planRef"
  ) then
    raise exception 'plan fields are protected';
  end if;
  return new;
end;
$$;

-- ---------------------------------------------------------------------------
-- 3. Self-verification.
-- ---------------------------------------------------------------------------
do $$
declare
  v_has_flag boolean;
begin
  select p.prosrc like '%app.plan_write_ok%' into v_has_flag
    from pg_proc p join pg_namespace n on n.oid = p.pronamespace
   where n.nspname = 'public' and p.proname = 'protect_user_plan';

  if not coalesce(v_has_flag, false) then
    raise exception 'protect_user_plan does not honour app.plan_write_ok';
  end if;

  select p.prosrc like '%set_config(''app.plan_write_ok'', ''1'', true)%' into v_has_flag
    from pg_proc p join pg_namespace n on n.oid = p.pronamespace
   where n.nspname = 'public' and p.proname = 'accept_elite_offer';

  if not coalesce(v_has_flag, false) then
    raise exception 'accept_elite_offer does not raise the plan-write flag';
  end if;
end;
$$;
