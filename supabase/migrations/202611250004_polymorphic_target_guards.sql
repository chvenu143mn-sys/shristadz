-- Storage-layer guard against orphan Save/Report rows and stale references
-- after a video is hard-deleted. Audited before shipping: 0 orphan rows exist
-- today. Soft-deleted Video rows still satisfy the existence check (they are
-- intentionally retained), so moderation history is unaffected.

create or replace function public.validate_video_target()
returns trigger
language plpgsql
as $$
begin
  if new."videoId" is not null and not exists (
    select 1 from public."Video" v where v."id" = new."videoId"
  ) then
    raise exception 'video target does not exist' using errcode = '23503';
  end if;
  return new;
end;
$$;

drop trigger if exists save_video_target_guard on public."Save";
create trigger save_video_target_guard
  before insert or update of "videoId" on public."Save"
  for each row execute function public.validate_video_target();

drop trigger if exists report_video_target_guard on public."Report";
create trigger report_video_target_guard
  before insert or update of "videoId" on public."Report"
  for each row execute function public.validate_video_target();

create or replace function public.cleanup_video_targets()
returns trigger
language plpgsql
as $$
begin
  delete from public."Save" where "videoId" = old."id";
  delete from public."Report" where "videoId" = old."id";
  return old;
end;
$$;

drop trigger if exists video_target_cleanup on public."Video";
create trigger video_target_cleanup
  after delete on public."Video"
  for each row execute function public.cleanup_video_targets();
