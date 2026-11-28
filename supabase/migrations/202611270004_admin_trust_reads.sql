-- 202611270004_admin_trust_reads.sql
--
-- Phase 3 admin console reads and writes: one read RPC the creator-trust
-- drawer calls on open, and one write RPC behind its four buttons.
--
-- Both are service-role only. The write needs "autoPublishOverride" from
-- migration 1 and locks the same "User" row the strike helper locks, so it
-- belongs with the read rather than in the admin app.
--
-- No plan-to-limit mapping exists in SQL: the admin GET route reads User.plan,
-- maps it with planVideoLimit from the shared upload-policy module, and passes
-- both limits in. The drawer and the creator's own page therefore cannot
-- disagree by construction.
--
-- Hand-applied via SQL editor / MCP. NOT safe for ORM schema-sync tooling.

-- ---------------------------------------------------------------------------
-- 1. admin_creator_trust(...) — one round trip per drawer open
-- ---------------------------------------------------------------------------
create or replace function public.admin_creator_trust(
  p_user_id text,
  p_plan_limit int,
  p_daily_limit int
) returns jsonb
language plpgsql
stable
security definer
set search_path to 'public','pg_temp'
as $$
declare
  v_user jsonb;
  v_live int := 0;
  v_approvals int := 0;
  v_hold jsonb;
  v_strikes jsonb := '[]'::jsonb;
  v_verdicts jsonb := '[]'::jsonb;
  v_removed int := 0;
  v_with_asset int := 0;
begin
  select jsonb_build_object(
           'id', u.id,
           'name', u.name,
           'username', u.username,
           'role', u.role,
           'plan', u.plan,
           'accountStatus', u."accountStatus",
           'autoPublishOverride', u."autoPublishOverride"
         )
    into v_user
    from public."User" u
   where u.id = p_user_id;

  if v_user is null then
    return jsonb_build_object('ok', false, 'error', 'NOT_FOUND');
  end if;

  select count(*) into v_live
    from public."CreatorStrike"
   where "creatorId" = p_user_id
     and "createdAt" > now() - interval '90 days';

  -- Consecutive approvals since the last strike: a strike resets the streak
  -- even after it stops counting toward a hold.
  select count(*) into v_approvals
    from public."CreatorModerationVerdict" v
   where v."creatorId" = p_user_id
     and v.outcome = 'APPROVED'
     and v."createdAt" > coalesce(
           (select max(s."createdAt") from public."CreatorStrike" s
             where s."creatorId" = p_user_id),
           '-infinity'::timestamptz);

  select coalesce(
           jsonb_agg(
             jsonb_build_object(
               'actionKey', s."actionKey",
               'reason', s.reason,
               'createdAt', s."createdAt",
               'live', s."createdAt" > now() - interval '90 days'
             )
             order by s."createdAt" desc
           ),
           '[]'::jsonb
         )
    into v_strikes
    from public."CreatorStrike" s
   where s."creatorId" = p_user_id;

  -- The latest enforcing hold: the greatest "endsAt" among the live holds that
  -- enforce under migration 2's definitions. Independent of allowance.reason,
  -- because a suspended creator can still carry a live hold.
  select jsonb_build_object(
           'startsAt', h."startsAt",
           'endsAt', h."endsAt",
           'source', h.source,
           'reason', h.reason
         )
    into v_hold
    from public."CreatorUploadHold" h
   where h."creatorId" = p_user_id
     and h."endsAt" > now()
     and (h.source = 'ADMIN' or v_live >= 3)
   order by h."endsAt" desc, h."startsAt" desc
   limit 1;

  select coalesce(
           jsonb_agg(
             jsonb_build_object(
               'videoId', r."videoId",
               'outcome', r.outcome,
               'reason', r.reason,
               'createdAt', r."createdAt",
               'actorId', r."actorId"
             )
             order by r."createdAt" desc
           ),
           '[]'::jsonb
         )
    into v_verdicts
    from (
      select v."videoId", v.outcome, v.reason, v."createdAt", v."actorId"
        from public."CreatorModerationVerdict" v
       where v."creatorId" = p_user_id
       order by v."createdAt" desc
       limit 20
    ) r;

  -- Fingerprint capture is best-effort by design. A zero here is the signal
  -- that a referer-gated CDN is silently rejecting every segment and the
  -- re-upload check has gone dark.
  select count(*) into v_removed
    from public."Video"
   where "creatorId" = p_user_id
     and status = 'REMOVED';

  select count(*) into v_with_asset
    from public."Video"
   where "creatorId" = p_user_id
     and status = 'REMOVED'
     and "assetFingerprint" is not null;

  return jsonb_build_object(
    'user', v_user,
    'eligible', public.creator_auto_publish_eligible(p_user_id),
    'approvalsSinceStrike', v_approvals,
    'approvalsNeeded', 10,
    'liveStrikes', v_live,
    'strikes', v_strikes,
    'hold', v_hold,
    'allowance', public.resolve_upload_allowance(p_user_id, p_plan_limit, p_daily_limit),
    'fingerprintCoverage', jsonb_build_object(
      'removed', v_removed,
      'withAssetFingerprint', v_with_asset
    ),
    'recentVerdicts', v_verdicts
  );
end;
$$;

revoke all on function public.admin_creator_trust(text,integer,integer) from public, anon, authenticated;
grant execute on function public.admin_creator_trust(text,integer,integer) to service_role;

-- ---------------------------------------------------------------------------
-- 2. admin_set_creator_trust(...) — the drawer's four buttons
-- ---------------------------------------------------------------------------
create or replace function public.admin_set_creator_trust(
  p_admin_id text,
  p_user_id text,
  p_action text,
  p_reason text,
  p_days int default null,
  p_ip text default null,
  p_request_id text default null
) returns jsonb
language plpgsql
security definer
set search_path to 'public','pg_temp'
as $$
declare
  v_reason text := nullif(btrim(coalesce(p_reason, '')), '');
  v_old text;
  v_action_name text;
  v_before jsonb;
  v_after jsonb;
  v_now timestamptz := now();
  v_hold public."CreatorUploadHold"%rowtype;
  v_holds jsonb;
  v_hold_ids jsonb;
  v_days int;
begin
  if p_user_id is null then
    return jsonb_build_object('ok', false, 'error', 'NOT_FOUND');
  end if;

  if p_action is null
     or p_action not in ('grant','revoke','lift-hold','extend-hold') then
    return jsonb_build_object('ok', false, 'error', 'UNKNOWN_ACTION');
  end if;

  if v_reason is null then
    return jsonb_build_object('ok', false, 'error', 'REASON_REQUIRED');
  end if;

  if p_action = 'extend-hold' then
    v_days := p_days;
    if v_days is null or v_days < 1 then
      return jsonb_build_object('ok', false, 'error', 'DAYS_REQUIRED');
    end if;
  end if;

  -- Serialises with _record_strike, which locks the same row.
  select "autoPublishOverride" into v_old
    from public."User"
   where id = p_user_id
   for update;

  if not found then
    return jsonb_build_object('ok', false, 'error', 'NOT_FOUND');
  end if;

  if p_action in ('grant','revoke') then
    update public."User"
       set "autoPublishOverride" = case p_action
             when 'grant' then 'GRANT'
             else 'REVOKE'
           end
     where id = p_user_id;

    v_action_name := case p_action
      when 'grant' then 'auto_publish_grant'
      else 'auto_publish_revoke'
    end;

    v_before := jsonb_build_object('autoPublishOverride', v_old);
    v_after := jsonb_build_object(
      'autoPublishOverride',
      case p_action when 'grant' then 'GRANT' else 'REVOKE' end
    );
  elsif p_action = 'lift-hold' then
    select coalesce(
             jsonb_agg(
               jsonb_build_object('id', h.id, 'endsAt', h."endsAt")
               order by h."endsAt" desc
             ),
             '[]'::jsonb
           )
      into v_holds
      from public."CreatorUploadHold" h
     where h."creatorId" = p_user_id
       and h."endsAt" > v_now;

    if jsonb_array_length(v_holds) = 0 then
      return jsonb_build_object('ok', false, 'error', 'NO_HOLD');
    end if;

    -- Every live hold, whatever its source: lifting only the effective one
    -- could leave a shorter live hold behind and the creator still blocked.
    update public."CreatorUploadHold"
       set "endsAt" = v_now
     where "creatorId" = p_user_id
       and "endsAt" > v_now;

    select coalesce(
             jsonb_agg(
               jsonb_build_object('id', (e->>'id')::uuid, 'endsAt', v_now)
               order by (e->>'endsAt')::timestamptz desc
             ),
             '[]'::jsonb
           )
      into v_hold_ids
      from jsonb_array_elements(v_holds) e;

    v_action_name := 'hold_lift';
    v_before := jsonb_build_object('holds', v_holds);
    v_after := jsonb_build_object('holds', v_hold_ids);
  else
    -- extend-hold: the live hold with the later "endsAt" gets the new date,
    -- whichever source it is. Extending the shorter of two overlapping holds
    -- would not move the date the creator actually sees.
    select h.* into v_hold
      from public."CreatorUploadHold" h
     where h."creatorId" = p_user_id
       and h."endsAt" > v_now
     order by h."endsAt" desc, h."startsAt" desc
     limit 1;

    if v_hold.id is not null then
      update public."CreatorUploadHold"
         set "endsAt" = v_now + (v_days * interval '1 day')
       where id = v_hold.id;

      v_before := jsonb_build_object('id', v_hold.id, 'endsAt', v_hold."endsAt");
      v_after := jsonb_build_object(
        'id', v_hold.id,
        'endsAt', v_now + (v_days * interval '1 day')
      );
    else
      insert into public."CreatorUploadHold"
        ("creatorId","startsAt","endsAt",source,reason,"createdBy")
      values (
        p_user_id,
        v_now,
        v_now + (v_days * interval '1 day'),
        'ADMIN',
        v_reason,
        p_admin_id
      )
      returning * into v_hold;

      v_before := null;
      v_after := jsonb_build_object('id', v_hold.id, 'endsAt', v_hold."endsAt");
    end if;

    v_action_name := 'hold_extend';
  end if;

  -- Written inside the same transaction, so a grant cannot exist without its
  -- trail. admin_id comes from the caller: a service-role connection has no
  -- auth.uid(). The column is uuid (a real admin row id), while the route and
  -- the RPC speak text like every other id in this schema.
  insert into admin_audit_log
    (admin_id, action, resource_type, resource_id, before, after, ip, request_id)
  values (
    p_admin_id::uuid,
    v_action_name,
    'User',
    p_user_id,
    v_before,
    v_after,
    p_ip,
    coalesce(nullif(btrim(coalesce(p_request_id, '')), ''), gen_random_uuid()::text)
  );

  return jsonb_build_object('ok', true, 'action', v_action_name);
end;
$$;

revoke all on function public.admin_set_creator_trust(text,text,text,text,integer,text,text) from public, anon, authenticated;
grant execute on function public.admin_set_creator_trust(text,text,text,text,integer,text,text) to service_role;

-- Rollback:
--   drop function public.admin_set_creator_trust(text,text,text,text,integer,text,text);
--   drop function public.admin_creator_trust(text,integer,integer);
