-- Referral program (war-room Part 20: invite-to-earn loop).
-- get_me_data lazily mints a referral code; claim_referral attributes signups;
-- record_referral_visit logs share-link visits.

create or replace function public.get_me_data(p_user_id text)
returns jsonb
language plpgsql
security definer
set search_path to 'public', 'pg_temp'
as $function$
declare
  v_result jsonb;
  v_code text;
begin
  if (auth.uid())::text is distinct from p_user_id then
    return null;
  end if;

  select "referralCode" into v_code from public."User" where "id" = p_user_id;
  if v_code is null then
    v_code := upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 8));
    update public."User" set "referralCode" = v_code where "id" = p_user_id and "referralCode" is null;
    select "referralCode" into v_code from public."User" where "id" = p_user_id;
  end if;

  select jsonb_build_object(
    'id', u."id", 'username', u."username", 'name', u."name",
    'image', u."image", 'isVerified', u."isVerified", 'bio', u."bio",
    'email', u."email",
    'referralCode', u."referralCode",
    'referralCount', coalesce(u."referralCount", 0),
    'followerCount', (select count(*) from public."Follow" f where f."followingId" = u."id"))
  into v_result
  from public."User" u
  where u."id" = p_user_id;
  return v_result;
end;
$function$;

revoke all on function public.get_me_data(text) from public;
grant execute on function public.get_me_data(text) to authenticated, service_role;

-- claim_referral: called after signup with the ref code from the share link.
create or replace function public.claim_referral(p_ref_code text)
returns jsonb
language plpgsql
security definer
set search_path to 'public', 'pg_temp'
as $function$
declare
  v_uid text := auth.uid()::text;
  v_referrer_id text;
begin
  if v_uid is null then
    return jsonb_build_object('ok', false, 'error', 'unauthorized');
  end if;

  if p_ref_code is null or length(btrim(p_ref_code)) < 4 then
    return jsonb_build_object('ok', false, 'error', 'invalid_code');
  end if;

  select "id" into v_referrer_id
  from public."User"
  where "referralCode" = upper(btrim(p_ref_code));

  if v_referrer_id is null or v_referrer_id = v_uid then
    return jsonb_build_object('ok', false, 'error', 'invalid_code');
  end if;

  update public."User"
  set "referredBy" = v_referrer_id, "updatedAt" = now()
  where "id" = v_uid and "referredBy" is null;

  if found then
    update public."User"
    set "referralCount" = coalesce("referralCount", 0) + 1, "updatedAt" = now()
    where "id" = v_referrer_id;

    insert into public.referral_events (referrer_id, referred_id, ref_code, event_type)
    values (v_referrer_id, v_uid, upper(btrim(p_ref_code)), 'signup');
  end if;

  return jsonb_build_object('ok', true);
end;
$function$;

revoke all on function public.claim_referral(text) from public;
grant execute on function public.claim_referral(text) to authenticated, service_role;

-- record_referral_visit: fire-and-forget when a ?ref= link lands.
create or replace function public.record_referral_visit(p_ref_code text)
returns jsonb
language plpgsql
security definer
set search_path to 'public', 'pg_temp'
as $function$
declare
  v_referrer_id text;
begin
  if p_ref_code is null or length(btrim(p_ref_code)) < 4 then
    return jsonb_build_object('ok', false);
  end if;

  select "id" into v_referrer_id
  from public."User"
  where "referralCode" = upper(btrim(p_ref_code));

  if v_referrer_id is null then
    return jsonb_build_object('ok', false);
  end if;

  insert into public.referral_events (referrer_id, ref_code, event_type)
  values (v_referrer_id, upper(btrim(p_ref_code)), 'visit');

  return jsonb_build_object('ok', true);
end;
$function$;

revoke all on function public.record_referral_visit(text) from public;
grant execute on function public.record_referral_visit(text) to anon, authenticated, service_role;
