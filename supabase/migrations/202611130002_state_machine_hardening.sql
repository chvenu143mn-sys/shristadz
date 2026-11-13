-- 202611130002_state_machine_hardening.sql
--
-- State-machine hardening sweep (audit 2026-11-13). Closes the dead states
-- and unguarded transitions found in the implicit-state-machine review:
--
--   1. Video.scheduledAt + idx_video_scheduled_due are dead: the publish path
--      passes p_scheduled_at (undefined was dropped from publish_video in
--      20260914100000) and no worker ever flips PENDING -> PUBLISHED, so a
--      scheduled post would sit invisible forever. Remove the state so it
--      cannot be created (AGENTS.md TODO-001).
--   2. Tighten unreachable CHECK values: EliteGrant.REVOKED,
--      CreatorApplication.REVIEW and device_registrations 'inactive' are
--      declared but have no writer anywhere; existing rows (if any) map to
--      the nearest reachable state, then the constraints close.
--   3. Elite OFFERED is a half-open state: a stale offer blocks new requests
--      (the open partial unique index includes OFFERED) and nothing ever
--      expires it. The reconcile sweep now expires offers past validUntil.
--   4. notification_campaigns 'expired' was declared but never written: the
--      processor now marks lapsed campaigns.
--   5. DealSlot 'EXPIRED' was declared but never written: expire_deals()
--      and reserve_deal_post() now sweep stale RESERVED slots.
--
-- Hand-applied via SQL editor (repo convention; no ORM push).

-- ---------------------------------------------------------------------------
-- 1. Remove the dead scheduled-posting state
-- ---------------------------------------------------------------------------
alter table public."Video" drop column if exists "scheduledAt";
drop index if exists idx_video_scheduled_due;

-- ---------------------------------------------------------------------------
-- 2a. EliteGrant: REVOKED has no writer (no RPC/route sets it)
-- ---------------------------------------------------------------------------
update public."EliteGrant"
   set state = 'EXPIRED'
 where state = 'REVOKED';

alter table public."EliteGrant" drop constraint if exists "elitegrant_state_check";
alter table public."EliteGrant" add constraint "elitegrant_state_check" check (
  state = any (array['REQUESTED','OFFERED','ACTIVE','DECLINED',
                     'REJECTED','EXPIRED'])
);

-- ---------------------------------------------------------------------------
-- 2b. CreatorApplication: REVIEW has no writer (submit v2 writes PENDING only)
-- ---------------------------------------------------------------------------
update public."CreatorApplication"
   set status = 'PENDING',
       "updatedAt" = now()
 where status = 'REVIEW';

alter table public."CreatorApplication" drop constraint if exists "CreatorApplication_status_check";
alter table public."CreatorApplication" add constraint "CreatorApplication_status_check" check (
  status = any (array['PENDING','APPROVED','REJECTED'])
);

-- ---------------------------------------------------------------------------
-- 2c. device_registrations: 'inactive' has no writer (revoke/expire write
--      'revoked'; upsert writes 'active')
-- ---------------------------------------------------------------------------
update public.device_registrations
   set status = 'revoked',
       revoked_at = coalesce(revoked_at, now()),
       updated_at = now()
 where status = 'inactive';

alter table public.device_registrations drop constraint if exists device_registrations_status_check;
alter table public.device_registrations add constraint device_registrations_status_check check (
  status in ('active', 'revoked')
);

-- ---------------------------------------------------------------------------
-- 3. Elite OFFERED expiry inside reconcile_subscriptions
--    Adds OFFERED rows past validUntil to the existing elite sweep (they are
--    plain state flips — the holder's paid plan is untouched, so no
--    apply_plan_event call). Expiring them unblocks submit_elite_request,
--    whose open unique index includes OFFERED.
-- ---------------------------------------------------------------------------
create or replace function public.reconcile_subscriptions(
  p_grace interval default interval '2 days',
  p_limit integer default 200
)
returns jsonb
language plpgsql
security definer
set search_path to 'public', 'pg_temp'
as $$
declare
  v_row     record;
  v_expired integer := 0;
  v_checked integer := 0;
  v_elite   integer := 0;
  v_stale   integer := 0;
begin
  -- Elite grants lapse on the day they were granted, with no grace period.
  -- OFFERED rows (holder on a paid plan) expire the same way: the offer is
  -- only valid until validUntil, and a lapsed offer must not block a new
  -- request (the partial unique index includes OFFERED).
  for v_row in
    select g.id, g."userId", g.state
      from public."EliteGrant" g
      join public."User" u on u.id = g."userId"
     where g.state in ('ACTIVE', 'OFFERED')
       and g."validUntil" is not null
       and g."validUntil" < now()
       and (g.state = 'OFFERED' or u.plan = 'ELITE')
     order by g."validUntil" asc
     limit greatest(1, least(p_limit, 1000))
     for update skip locked
  loop
    begin
      if v_row.state = 'OFFERED' then
        update public."EliteGrant" set state = 'EXPIRED' where id = v_row.id;
        v_elite := v_elite + 1;
      else
        -- EXPIRED rather than NONE: plan_status_next('NONE') has no EXPIRED->ACTIVE
        -- issue, but 'ACTIVE' -> 'EXPIRED' is the reachable edge (202610150001),
        -- and EXPIRED -> ACTIVE is allowed so a later re-grant still works.
        perform public.apply_plan_event(
          p_user_id   => v_row."userId",
          p_event     => 'EXPIRED',
          p_to_plan   => 'FREE',
          p_to_status => 'EXPIRED',
          p_reason    => 'reconcile: elite grant lapsed',
          p_actor     => 'reconcile',
          p_meta      => jsonb_build_object('grantId', v_row.id)
        );
        update public."EliteGrant" set state = 'EXPIRED' where id = v_row.id;
        v_elite := v_elite + 1;
      end if;
    exception when others then
      continue;   -- one bad row must not abort the sweep
    end;
  end loop;

  for v_row in
    select id, plan, "planStatus"
      from public."User"
     where "planStatus" in ('ACTIVE', 'PAST_DUE')
       and "planRenewsAt" is not null
       and "planRenewsAt" < (now() - p_grace)
     order by "planRenewsAt" asc
     limit greatest(1, least(p_limit, 1000))
     for update skip locked
  loop
    v_checked := v_checked + 1;

    begin
      perform public.apply_plan_event(
        p_user_id      => v_row.id,
        p_event        => 'EXPIRED',
        p_to_plan      => v_row.plan,
        p_to_status    => 'EXPIRED',
        p_reason       => 'reconcile: paid period lapsed',
        p_actor        => 'reconcile',
        p_provider_ref => null,
        p_meta         => jsonb_build_object('previousStatus', v_row."planStatus")
      );
      v_expired := v_expired + 1;
    exception when others then
      -- One bad row must not abort the whole sweep.
      continue;
    end;
  end loop;

  -- Abandoned checkouts. A pending checkout is intent, not entitlement: after
  -- the window in which Razorpay would have delivered its webhook, it can only
  -- block the customer from starting a new one. Clearing it restores the
  -- ability to subscribe; it grants nothing, because access is written only by
  -- apply_plan_event() on a verified webhook.
  with swept as (
    update public."User" u
       set "pendingSubscriptionId" = null,
           "pendingPlanId"         = null,
           "pendingSinceAt"        = null
     where u."pendingSubscriptionId" is not null
       and coalesce(u."pendingSinceAt", to_timestamp(0)) < now() - interval '24 hours'
       and u."planRef" is distinct from u."pendingSubscriptionId"
     returning u.id
  )
  select count(*) into v_stale from swept;

  return jsonb_build_object(
    'checked', v_checked,
    'expired', v_expired,
    'eliteExpired', v_elite,
    'stalePendingCleared', v_stale
  );
end;
$$;

revoke all on function public.reconcile_subscriptions(interval, integer) from public, anon, authenticated;
grant execute on function public.reconcile_subscriptions(interval, integer) to service_role;

-- ---------------------------------------------------------------------------
-- 4. notification_campaigns: mark lapsed campaigns 'expired'
--    The processor predicate already excluded them (expires_at > now), but
--    nothing ever set the status, so 'expired' was unreachable. Sweep first.
-- ---------------------------------------------------------------------------
create or replace function public.process_notification_campaigns(p_batch integer default 500)
returns integer
language plpgsql
security definer
set search_path to 'public'
as $function$
declare
  v_processed integer := 0;
  v_camp public.notification_campaigns;
  v_ids text[];
  v_chunk text[];
  v_i integer;
  v_id text;
begin
  -- Lapsed campaigns are terminal: past their expiry they must never send.
  update public.notification_campaigns
     set status = 'expired', updated_at = now()
   where status in ('approved', 'scheduled', 'sending')
     and expires_at is not null
     and expires_at < now();

  for v_camp in
    select * from public.notification_campaigns
     where status in ('approved', 'scheduled', 'sending')
       and (schedule_at is null or schedule_at <= now())
       and (expires_at is null or expires_at > now())
     order by schedule_at asc nulls first
     limit 10
  loop
    if v_camp.status = 'sending' and v_camp.batch_size > 0 then
      -- resume: continue processing in batches (each call processes one batch)
      null;
    end if;

    if v_camp.status in ('approved', 'scheduled') then
      update public.notification_campaigns set status = 'sending', started_at = now(), updated_at = now()
       where id = v_camp.id;
    end if;

    -- resolve audience
    if v_camp.audience = 'test' then
      v_ids := v_camp.user_ids;
    elsif v_camp.audience = 'specific' then
      v_ids := v_camp.user_ids;
    else
      select array_agg(id::text) into v_ids from public."User";
    end if;

    if v_ids is null then
      update public.notification_campaigns set status = 'completed', completed_at = now(), updated_at = now()
       where id = v_camp.id;
      continue;
    end if;

    v_i := 1;
    while v_i <= coalesce(array_length(v_ids, 1), 0) loop
      v_chunk := v_ids[v_i:v_i + v_camp.batch_size - 1];
      insert into public."Notification" ("id","userId","type","title","body","isRead","createdAt","data")
      select gen_random_uuid()::text, u.id, 'broadcast', v_camp.title, v_camp.body, false, now(),
             jsonb_build_object('destination', v_camp.destination, 'campaignId', v_camp.id)
        from unnest(v_chunk) as u(id);
      v_processed := v_processed + coalesce(array_length(v_chunk, 1), 0);
      v_i := v_i + v_camp.batch_size;
      -- One batch per invocation when throttling is configured; otherwise keep
      -- going until the full audience is processed in this call.
      if v_camp.throttle_ms > 0 then
        exit;
      end if;
    end loop;

    -- if we processed the full list, mark completed
    if v_i > coalesce(array_length(v_ids, 1), 0) then
      update public.notification_campaigns set status = 'completed', completed_at = now(), updated_at = now()
       where id = v_camp.id;
    end if;
  end loop;

  return v_processed;
end;
$function$;

comment on function public.process_notification_campaigns is
  'Processes due approved/scheduled campaigns. Runs on pg_cron.';

revoke all on function public.process_notification_campaigns(integer) from public, anon, authenticated;
grant execute on function public.process_notification_campaigns(integer) to service_role;

-- ---------------------------------------------------------------------------
-- 5a. DealSlot: expire stale RESERVED slots inside the existing deal sweep
-- ---------------------------------------------------------------------------
create or replace function public.expire_deals()
returns integer
language plpgsql
security definer
set search_path to 'public', 'pg_temp'
as $$
declare n integer;
begin
  update public."Deal"
     set status = 'EXPIRED', "updatedAt" = now()
   where status = 'ACTIVE'
     and "endsAt" is not null and "endsAt" <= now();
  get diagnostics n = row_count;

  -- Reserved slots that outlived their expiry are dead weight: they block a
  -- brand from reserving again and never become AVAILABLE on their own.
  update public."DealSlot"
     set "status" = 'EXPIRED'
   where "status" = 'RESERVED'
     and "expiresAt" is not null and "expiresAt" <= now();

  return n;
end $$;

grant execute on function public.expire_deals() to service_role;
revoke execute on function public.expire_deals() from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- 5b. DealSlot: sweep stale RESERVED slots before reserving (same rule, at the
--      point of use, so a brand is never told "no slot" because of a stale row)
-- ---------------------------------------------------------------------------
create or replace function public.reserve_deal_post(p_user_id text, p_category_slug text)
returns text
language plpgsql
security definer
set search_path to 'public', 'pg_temp'
as $$
declare
  v_categoryId text;
  v_slotId text;
  v_role text;
begin
  if p_user_id is null or p_category_slug is null then
    return null;
  end if;

  -- Only BRAND users can reserve slots
  select role into v_role from public."User" where id = p_user_id;
  if v_role != 'BRAND' then
    return null;
  end if;

  -- Find the category
  select id into v_categoryId
  from public."DealCategory"
  where slug = p_category_slug and "isActive" = true;

  if v_categoryId is null then
    return null;
  end if;

  -- Expire this brand's stale reservations first so a lapsed hold never
  -- masquerades as capacity lost.
  update public."DealSlot"
     set "status" = 'EXPIRED'
   where "categoryId" = v_categoryId
     and "brandId" = p_user_id
     and "status" = 'RESERVED'
     and "expiresAt" is not null and "expiresAt" <= now();

  -- Try to find an available slot for this brand in this category
  select id into v_slotId
  from public."DealSlot"
  where "categoryId" = v_categoryId and "brandId" = p_user_id and "status" = 'AVAILABLE'
  for update skip locked
  limit 1;

  if v_slotId is not null then
    -- Mark slot as reserved
    update public."DealSlot" set 
      "status" = 'RESERVED',
      "reservedAt" = now()
    where id = v_slotId;
    return v_slotId;
  end if;

  -- Try to reserve a new slot (admin has configured capacity)
  begin
    -- Try to create a new slot for this brand
    insert into public."DealSlot" ("categoryId", "brandId", "status", "reservedAt")
    values (v_categoryId, p_user_id, 'RESERVED', now())
    returning id into v_slotId;

    if v_slotId is not null then
      return v_slotId;
    end if;
  exception when unique_violation then
    -- Another transaction beat us to it, try again
    select id into v_slotId
    from public."DealSlot"
    where "categoryId" = v_categoryId and "brandId" = p_user_id and "status" = 'AVAILABLE'
    for update skip locked
    limit 1;

    if v_slotId is not null then
      update public."DealSlot" set 
        "status" = 'RESERVED',
        "reservedAt" = now()
      where id = v_slotId;
      return v_slotId;
    end if;
  end;

  return null;
end;
$$;
