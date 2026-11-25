-- Suppress duplicate COMMENT notifications at the storage layer. The table
-- already has dedupeKey/collapseKey columns but no producer writes them, so
-- repeated comment churn can flood an inbox. A BEFORE INSERT trigger derives
-- the key and silently skips a same (recipient, actor, video) notification
-- within one hour. Other notification types are untouched.

create or replace function public.dedupe_notification_insert()
returns trigger
language plpgsql
set search_path = public
as $$
declare
  v_key text;
begin
  if new.type <> 'COMMENT' then
    return new;
  end if;

  v_key := coalesce(
    new."dedupeKey",
    'comment:' || coalesce(new."actorId", '') || ':' || coalesce(new.data->>'videoId', '')
  );
  new."dedupeKey" := v_key;

  if exists (
    select 1
    from public."Notification" n
    where n."userId" = new."userId"
      and n.type = 'COMMENT'
      and n."dedupeKey" = v_key
      and n."createdAt" > now() - interval '1 hour'
  ) then
    return null;
  end if;
  return new;
end;
$$;

drop trigger if exists notification_dedupe_guard on public."Notification";
create trigger notification_dedupe_guard
  before insert on public."Notification"
  for each row execute function public.dedupe_notification_insert();
