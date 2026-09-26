-- Backfill: this DDL already exists in the live project but was never captured in
-- the repo, so a database provisioned from supabase/migrations alone would accept
-- Supabase Auth signups without ever creating the matching public."User" row.
-- The function body below is byte-for-byte pg_get_functiondef() of the live object.

create or replace function public.handle_new_user()
 returns trigger
 language plpgsql
 security definer
 set search_path to 'public', 'pg_temp'
as $function$
declare
  base_username text;
  final_username text;
  attempt int;
begin
  if exists (select 1 from public."User" where id = new.id::text) then
    return new;
  end if;

  base_username := lower(regexp_replace(split_part(new.email, '@', 1), '[^a-z0-9_]', '', 'g'));
  if base_username = '' then
    base_username := 'user';
  end if;

  final_username := base_username;
  attempt := 0;
  while exists (select 1 from public."User" where username = final_username)
     or lower(final_username) in
        ('admin','administrator','support','staff','moderator','mod','official','getnayi','shristy',
         'system','bot','root','superuser','settings','login','signup','register','signin','logout',
         'upload','search','feed','discover','trending','saved','profile','edit','api','about','terms',
         'privacy','help','contact','brand','creators','creator','category','categories','video','videos',
         'user','users','account','verify','verified','team','security','report','notifications',
         'notification','messages','message','shop','store','cart','checkout','payment','billing',
         'premium','pro','enterprise','status','home','explore','following','followers','follow','like',
         'likes','share','sharing','download','downloads') loop
    attempt := attempt + 1;
    final_username := base_username || attempt::text;
    if attempt > 100 then
      exit;
    end if;
  end loop;

  begin
    insert into public."User"
      (id, email, username, name, image, role, "isVerified", "isAdmin", "followerCount", "followingCount", "likeCount", "videoCount", "createdAt", "updatedAt")
    values
      (new.id::text, new.email, final_username,
       coalesce(new.raw_user_meta_data->>'name', new.raw_user_meta_data->>'full_name', base_username),
       new.raw_user_meta_data->>'avatar_url',
       'USER',
       false, false, 0, 0, 0, 0, now(), now());
  exception
    when others then null;
  end;

  return new;
end;
$function$;

grant execute on function public.handle_new_user() to service_role;

-- Idempotent: create only when a project restored from this repo does not have it.
do $$
begin
  if not exists (
    select 1
    from pg_trigger
    where tgname = 'on_auth_user_created'
      and tgrelid = 'auth.users'::regclass
      and not tgisinternal
  ) then
    create trigger on_auth_user_created
      after insert on auth.users
      for each row
      execute function public.handle_new_user();
  end if;
end $$;
