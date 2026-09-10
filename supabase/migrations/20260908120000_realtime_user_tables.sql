-- Live-update foundation: publish the three user-facing tables to the
-- realtime publication so postgres_changes events flow to subscribed
-- clients (RLS still enforced per subscriber — anon/authenticated only ever
-- receive rows their SELECT policies allow).
--
-- Consumers:
--   Notification INSERT (own)  -> nav badge + activity list refresh
--   Comment INSERT (by video)  -> open comments sheet refresh
--   Video INSERT/UPDATE/DELETE -> feed freshness pill, moderation removal,
--                                 creator's own-library status refresh
alter publication supabase_realtime add table
  public."Notification",
  public."Comment",
  public."Video";
