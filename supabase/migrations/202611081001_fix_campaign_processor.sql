-- 202611081001_fix_campaign_processor.sql
--
-- Fix process_notification_campaigns (audit 2026-11-08): the resume branch
-- was a no-op and v_i reset to 1 on every pg_cron invocation, so a throttled
-- (throttle_ms > 0) campaign re-inserted the SAME first batch every 5 minutes
-- and never completed.
--
-- New behavior:
--   * Idempotent resume: recipients that already have a 'broadcast'
--     Notification carrying this campaignId are filtered out before inserting,
--     so repeated invocations never duplicate rows.
--   * Throttled campaigns: one batch per invocation, status stays 'sending'
--     until the remaining audience is exhausted (next tick resumes).
--   * Non-throttled campaigns: unchanged (full audience per invocation).
--   * A campaign with zero remaining recipients is marked completed.
--
-- Also cleans up duplicate Notification rows created by the previous buggy
-- processor (keeps the earliest per user/campaign, campaign-origin only).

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
      select array_agg(id::text) into v_ids from public."User";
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
  'Processes due approved/scheduled campaigns idempotently. Runs on pg_cron.';

-- Clean up duplicates created by the previous buggy processor: keep the
-- earliest Notification per (user, campaignId) for campaign-origin broadcasts.
delete from public."Notification" n
 using public."Notification" n2
 where n."userId" = n2."userId"
   and n.type = 'broadcast'
   and n.data is not null
   and n2.data is not null
   and n.data->>'campaignId' is not null
   and n.data->>'campaignId' = n2.data->>'campaignId'
   and n."createdAt" > n2."createdAt";
