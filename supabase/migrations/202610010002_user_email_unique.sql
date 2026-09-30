-- 202610010002: Ensure email uniqueness is enforced at the database level (SEC-FIX-07)
--
-- Problem: In rare race conditions or when the auth layer is bypassed,
-- duplicate accounts with the same email could be created. This migration
-- adds a defensive unique index on the User.email column if one doesn't exist.
--
-- Note: Supabase Auth (auth.users) already enforces uniqueness at the auth layer.
-- This is a defense-in-depth measure for the public User table.

-- Add unique index on email if the column exists
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'User' AND column_name = 'email'
  ) THEN
    IF NOT EXISTS (
      SELECT 1 FROM pg_indexes
      WHERE schemaname = 'public' AND tablename = 'User' AND indexname = 'user_email_unique'
    ) THEN
      -- Unquoted identifiers fold to lowercase: the index is (and is checked
      -- as) user_email_unique so this block is idempotent on re-run.
      CREATE UNIQUE INDEX user_email_unique ON public."User" (email) WHERE email IS NOT NULL;
    END IF;
  END IF;
END
$$;