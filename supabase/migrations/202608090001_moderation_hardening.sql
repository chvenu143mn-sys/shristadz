-- Moderation hardening: report volume guard + protected moderation columns.
-- Apply via Supabase SQL editor / supabase CLI (files under supabase/migrations are applied manually today).
-- NOT Prisma-modeled; never accept `prisma db push` drop proposals for objects created here.

-- 1. Report volume guard: max 5 reports per user per calendar day.
create or replace function check_report_limit()
returns trigger
language plpgsql
as $$
declare
  today_count int;
begin
  select count(*)
    into today_count
    from "Report"
   where "reporterId" = NEW."reporterId"
     and "createdAt" >= date_trunc('day', now());

  if today_count >= 5 then
    raise exception 'report limit reached';
  end if;

  return NEW;
end;
$$;

drop trigger if exists tr_report_limit on "Report";
create trigger tr_report_limit
  before insert on "Report"
  for each row
  execute function check_report_limit();

-- 2. Protect Video moderation columns from direct user writes.
--    Users may still insert/update content fields via the column grants wired to the app;
--    only service_role may flip moderation state.
create or replace function protect_video_status()
returns trigger
language plpgsql
as $$
begin
  if auth.role() <> 'service_role'
     and (
       NEW."status" is distinct from OLD."status"
       or NEW."contentType" is distinct from OLD."contentType"
       or NEW."isFeatured" is distinct from OLD."isFeatured"
     ) then
    raise exception 'moderation fields are protected';
  end if;

  return NEW;
end;
$$;

drop trigger if exists tr_video_status_protect on "Video";
create trigger tr_video_status_protect
  before update on "Video"
  for each row
  execute function protect_video_status();

-- 3. Protect User role/admin columns from direct user writes.
create or replace function protect_user_roles()
returns trigger
language plpgsql
as $$
begin
  if auth.role() <> 'service_role'
     and (
       NEW.role is distinct from OLD.role
       or NEW."isAdmin" is distinct from OLD."isAdmin"
     ) then
    raise exception 'role fields are protected';
  end if;

  return NEW;
end;
$$;

drop trigger if exists tr_user_roles_protect on "User";
create trigger tr_user_roles_protect
  before update on "User"
  for each row
  execute function protect_user_roles();
