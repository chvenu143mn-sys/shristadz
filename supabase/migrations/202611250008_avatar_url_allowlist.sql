-- Allowlist avatar URLs on NEW writes only. Existing rows are deliberately
-- untouched: 5 legitimate Google profile photos and 1 already-dead legacy CDN
-- URL are in production. Allowed hosts are the Bunny optimizer zone and
-- Google's profile-photo host; both are HTTPS-only.

create or replace function public.validate_avatar_url()
returns trigger
language plpgsql
set search_path = public
as $$
declare
  v_host text;
begin
  if new."image" is null then
    return new;
  end if;
  if new."image" !~ '^https://' then
    raise exception 'avatar URL must use https' using errcode = '22023';
  end if;
  v_host := lower(split_part(new."image", '/', 3));
  if v_host not in ('getnayi-images.b-cdn.net', 'lh3.googleusercontent.com') then
    raise exception 'avatar host is not allowlisted' using errcode = '22023';
  end if;
  return new;
end;
$$;

drop trigger if exists user_avatar_url_guard on public."User";
create trigger user_avatar_url_guard
  before insert or update of "image" on public."User"
  for each row execute function public.validate_avatar_url();
