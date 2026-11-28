-- 202611290002_onboarding_interest_tags.sql
--
-- The native app's onboarding interest picker (apps/mobile
-- src/features/auth/screens/OnboardingScreen.tsx) collects free-form hashtags
-- and posts them to /api/onboarding/hashtags. That endpoint did not exist, so
-- every mobile signup's picks were thrown away.
--
-- There is no column that can hold them honestly:
--   * User."preferredCategories" holds Category SLUGS and is filtered by
--     complete_my_onboarding against the live "Category" table, so a hashtag
--     written there is either dropped by the RPC or, on a direct write, sits in
--     a category-typed column waiting to be mis-read by the next
--     personalization feature.
--   * User."contentPreferences" is a jsonb array of a fixed enum
--     (REVIEW|DUPE|HAUL|GRWM|TUTORIAL|DEMO), not tags.
--
-- So: a dedicated `interestTags text[]`, plus a BEFORE INSERT OR UPDATE guard
-- that normalizes it for EVERY writer (route today, any future one). The guard
-- lowercases, trims, strips a leading '#', drops empty, >100 char, non-word
-- and duplicate entries, and caps at 20 - the same rules the endpoint and
-- publish_video apply,
-- so a hand-written UPDATE cannot store a shape the app cannot render.
--
-- Apply via Supabase SQL editor / MCP. Idempotent: safe to re-run.
-- Rollback: drop trigger + function, then
--   alter table public."User" drop column if exists "interestTags";

alter table public."User"
  add column if not exists "interestTags" text[];

create or replace function public.normalize_user_interest_tags()
returns trigger
language plpgsql
security definer
set search_path to 'public', 'pg_temp'
as $function$
begin
  with src as (
    select lower(btrim(btrim(x), '#')) as tag, ord
      from unnest(coalesce(new."interestTags", '{}'::text[])) with ordinality as u(x, ord)
  ),
  valid as (
    -- distinct on keeps the FIRST occurrence of each tag, so the order the
    -- caller sent is preserved (the mobile picker renders chips in that order).
    -- The charset bound mirrors validateHashtag() in src/lib/hashtags.ts: word
    -- characters plus the Latin-1/Latin-Extended and Latin-Extended-Additional
    -- letter ranges, so a hand-written UPDATE cannot store a tag the app would
    -- refuse to create.
    select distinct on (tag) tag, ord
      from src
     where length(tag) between 1 and 100
       and tag ~ '^[[:word:]À-ɏḀ-ỿ]+$'
     order by tag, ord
  )
  select coalesce(array_agg(tag order by ord), '{}'::text[])
    into new."interestTags"
    from (select tag, ord from valid order by ord limit 20) capped;

  return new;
end;
$function$;

drop trigger if exists user_interest_tags_guard on public."User";
create trigger user_interest_tags_guard
  before insert or update of "interestTags" on public."User"
  for each row execute function public.normalize_user_interest_tags();

-- No backfill: the column is new, so every existing row is NULL. Re-applying
-- this migration is a no-op because the guard already normalized any value a
-- previous apply let through. A blanket `update "User" set "interestTags" =
-- "interestTags"` was deliberately NOT included  -  it would fire every plain
-- BEFORE UPDATE guard on "User" (lifecycle/plan/email/role) for every row just
-- to rewrite an array that is already correct.
