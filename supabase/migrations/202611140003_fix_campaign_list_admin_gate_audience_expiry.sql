-- 202611140003_fix_campaign_list_admin_gate_audience_expiry.sql
--
-- Review remediation (2026-11-14, consolidated review):
--
-- 1. Security: `list_notification_campaigns()` was granted to `authenticated`
--    but never called `campaign_require_admin` — any signed-in user could
--    enumerate campaign titles/audience/status via the RPC. Add the same
--    admin gate every other campaign RPC uses.
--
-- 2. Audience parity: the processor's `all` branch selected every row of
--    `"User"` including SUSPENDED / DELETED / DELETION_PENDING accounts,
--    unlike the admin broadcast route which excludes them. Filter to the
--    same set.
--
-- 3. Expiry reachability: the `expired` status exists in the CHECK but no
--    code ever writes it. A campaign past `expires_at` was skipped forever
--    and stayed `approved`/`scheduled`/`sending`. Mark due campaigns
--    `expired` (with `updated_at`), and keep processing only unexpired ones.
--
-- Forward-only and idempotent: safe to re-run.

-- ── Fix 1: admin gate on list ───────────────────────────────────────────
create or replace function public.list_notification_campaigns()
returns table (
  id uuid, title text, audience text, status text, schedule_at timestamp with time zone,
  created_by text, approved_by text, created_at timestamp with time zone, batch_size integer
)
language plpgsql
stable
security definer
set search_path to 'public'
as $function$
begin
  perform public.campaign_require_admin(auth.uid()::text);
  return query
    select c.id, c.title, c.audience, c.status, c.schedule_at,
           c.created_by, c.approved_by, c.created_at, c.batch_size
      from public.notification_campaigns c
     order by c.created_at desc;
end;
$function$;

-- ── Fix 2 + 3: audience parity + expiry transition ──────────────────────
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
begin
  -- Mark campaigns whose window has closed as expired (fix 3). This is done
  -- before the select loop so they are neither sent late nor stuck forever.
  update public.notification_campaigns
     set status = 'expired', updated_at = now()
   where status in ('approved', 'scheduled', 'sending')
     and expires_at is not null
     and expires_at <= now();

  for v_camp in
    select * from public.notification_campaigns
     where status in ('approved', 'scheduled', 'sending')
       and (schedule_at is null or schedule_at <= now())
       and (expires_at is null or expires_at > now())
     order by schedule_at asc nulls first
     limit 10
  loop
    if v_camp.status in ('approved', 'scheduled') then
      update public.notification_campaigns set status = 'sending', started_at = now(), updated_at = now()
       where id = v_camp.id;
    end if;

    -- resolve audience
    if v_camp.audience in ('test', 'specific') then
      v_ids := v_camp.user_ids;
    else
      -- Parity with the admin broadcast route: exclude closed accounts.
      select array_agg(id::text) into v_ids
        from public."User"
       where "accountStatus" not in ('SUSPENDED','DELETED','DELETION_PENDING');
    end if;

    -- Resume: drop recipients that already have a Notification for this
    -- campaign, so a throttled campaign never re-inserts (idempotent).
    if v_camp.status = 'sending' and v_ids is not null then
      select coalesce(array_agg(u.id), '{}') into v_ids
        from unnest(v_ids) as u(id)
       where not exists (
         select 1 from public."Notification" n
          where n."userId" = u.id
            and n.type = 'broadcast'
            and n.data is not null
            and n.data->>'campaignId' = v_camp.id::text
       );
    end if;

    if v_ids is null or array_length(v_ids, 1) = 0 then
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
      -- One batch per invocation when throttling is configured; the next tick
      -- resumes with the remaining recipients (see existence filter above).
      if v_camp.throttle_ms > 0 then
        exit;
      end if;
    end loop;

    -- full audience processed -> completed
    if v_i > coalesce(array_length(v_ids, 1), 0) then
      update public.notification_campaigns set status = 'completed', completed_at = now(), updated_at = now()
       where id = v_camp.id;
    end if;
  end loop;

  return v_processed;
end;
$function$;

comment on function public.process_notification_campaigns is
  'Processes due approved/scheduled campaigns idempotently. Runs on pg_cron. Expired campaigns transition to expired.';
