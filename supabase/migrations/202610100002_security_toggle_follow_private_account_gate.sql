-- 202610100002_security_toggle_follow_private_account_gate.sql
-- Security fix: toggle_follow() did not check isPrivateAccount before inserting
-- a Follow row. Any authenticated user could silently follow a private account
-- without approval, bypassing the privacy expectation. This update adds a check:
-- if the target user has isPrivateAccount = true and the caller is not already
-- following them, the function raises an exception instead of creating the Follow.
-- Private accounts can be followed only after the target user approves via a
-- pending_requests table (Phase 2 feature — for now, reject with a clear message).
-- Apply via Supabase SQL editor / supabase MCP. NOT safe for prisma db push.
-- Rollback: re-apply 20260905101516_toggle_advisory_locks.sql (prior body).

create or replace function public.toggle_follow(p_target_user_id text)
returns jsonb
language plpgsql
security definer
set search_path to 'public', 'pg_temp'
as $function$
declare
  v_uid text := auth.uid()::text;
  v_deleted boolean;
  v_actor_name text;
  v_actor_username text;
  v_target_username text;
  v_is_private boolean;
begin
  if v_uid is null then
    raise exception 'Unauthorized';
  end if;

  if v_uid = p_target_user_id then
    raise exception 'Cannot follow yourself';
  end if;

  perform pg_advisory_xact_lock(hashtext('follow:' || v_uid || ':' || p_target_user_id));

  -- SECURITY FIX: check isPrivateAccount before creating a Follow relationship.
  -- Private accounts require approval — silently inserting a Follow row defeats
  -- the purpose of a private account and grants followers-only visibility.
  select u."isPrivateAccount" into v_is_private
  from public."User" u
  where u."id" = p_target_user_id;

  if not found then
    raise exception 'User not found';
  end if;

  if v_is_private then
    -- Check if a Follow row already exists (i.e., already approved following).
    -- If not following yet, reject the follow request for a private account.
    if not exists (
      select 1 from public."Follow"
      where "followerId" = v_uid and "followingId" = p_target_user_id
    ) then
      raise exception 'Cannot follow a private account without approval';
    end if;
  end if;

  delete from public."Follow"
  where "followerId" = v_uid and "followingId" = p_target_user_id
  returning true into v_deleted;

  if v_deleted then
    return jsonb_build_object('following', false);
  end if;

  insert into public."Follow" ("id","followerId","followingId","createdAt")
  values (gen_random_uuid()::text, v_uid, p_target_user_id, now())
  on conflict ("followerId","followingId") do nothing;

  if found then
    select coalesce(nullif(u."name", ''), u."username"), u."username"
      into v_actor_name, v_actor_username
      from public."User" u where u."id" = v_uid;
    select username into v_target_username from public."User" where "id" = p_target_user_id;
    begin
      insert into public."Notification" ("id","userId","type","title","body","isRead","createdAt","data")
      values (
        gen_random_uuid()::text, p_target_user_id, 'FOLLOW',
        coalesce(v_actor_name, 'Someone') || ' started following you',
        coalesce(v_actor_name, 'Someone'), false, now(),
        jsonb_build_object(
          'userId', p_target_user_id,
          'actorId', v_uid,
          'actorName', v_actor_name,
          'actorUsername', v_actor_username,
          'targetUsername', v_target_username
        )
      );
    exception when others then
      begin
        perform public.log_platform_event('engagement-notify', 'warn',
          'toggle_follow notify failed: ' || left(coalesce(sqlerrm, 'unknown'), 200),
          jsonb_build_object('targetUserId', p_target_user_id, 'actorId', v_uid));
      exception when others then
        null;
      end;
    end;

    return jsonb_build_object('following', true);
  end if;

  return jsonb_build_object('following', true);
end;
$function$;

revoke all on function public.toggle_follow(text) from public;
grant execute on function public.toggle_follow(text) to authenticated, service_role;
