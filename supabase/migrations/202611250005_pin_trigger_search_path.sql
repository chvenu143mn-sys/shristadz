create or replace function public.validate_video_target()
returns trigger
language plpgsql
set search_path = public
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

create or replace function public.cleanup_video_targets()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  delete from public."Save" where "videoId" = old."id";
  delete from public."Report" where "videoId" = old."id";
  return old;
end;
$$;
