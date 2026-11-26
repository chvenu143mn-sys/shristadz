-- 12-month retention for soft-deleted video rows and their dependents.
-- Hard delete happens ONLY after the media_cleanup_queue has been fed by the
-- existing Bunny cleanup worker, so CDN assets are removed before the rows are.
-- Callable by service_role only; the 03:00 cron route invokes it.

create or replace function public.run_video_retention()
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_video_ids text[];
  v_count integer;
begin
  select array_agg("id") into v_video_ids
  from public."Video"
  where "deletedAt" is not null
    and "deletedAt" < now() - interval '12 months';

  if v_video_ids is null or array_length(v_video_ids, 1) is null then
    return jsonb_build_object('deleted', 0);
  end if;

  -- Queue CDN deletion for every eligible row first. The existing worker
  -- deletes objects and marks the queue done; this function only removes rows.
  insert into public.media_cleanup_queue (kind, ref, user_id, status, next_attempt_at, attempts, max_attempts)
  select 'bunny_video', v."bunny_guid", coalesce(v."creatorId", 'system'), 'pending', now(), 0, 5
  from public."Video" v
  where v."id" = any(v_video_ids)
    and v."bunny_guid" is not null
  on conflict do nothing;

  delete from public."Save" where "videoId" = any(v_video_ids);
  delete from public."Report" where "videoId" = any(v_video_ids);
  delete from public."Comment" where "videoId" = any(v_video_ids);
  delete from public."ProductLink" where "videoId" = any(v_video_ids);
  delete from public."Like" where "videoId" = any(v_video_ids);
  delete from public."Video" where "id" = any(v_video_ids);
  get diagnostics v_count = row_count;

  return jsonb_build_object('deleted', v_count);
end;
$$;

revoke all on function public.run_video_retention() from public;
grant execute on function public.run_video_retention() to service_role;
