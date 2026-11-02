-- 202610120006_videoupload_user_created_idx.sql
-- Bug audit 2026-10-11 — BUG-018 (index half).
--
-- BUG-018 fixed the daily-upload cap in src/app/api/videos/create-upload/route.ts:
-- it used to count published `Video` rows for the creator, which lag by one and
-- let a capped user mint an extra Bunny object. It now counts `VideoUpload`
-- sessions created today instead (route.ts:153-157, `userId = $1 AND createdAt
-- >= <utc midnight>`, count exact + head). create_upload_session() runs the
-- identical count inside the function (20260905100500_gf21_upload_idempotency.sql
-- :49-52) on the same request, so the table is scanned twice per upload attempt.
--
-- No index on ("userId", "createdAt") exists. The two that do cannot serve this
-- predicate:
--   - "VideoUpload_pending_created_idx" ("status", "createdAt") — leading column
--     is `status`, which the daily-cap count does not constrain, so Postgres
--     cannot use it for `userId = ?`.
--   - "VideoUpload_idempotency_key_idx" (idempotency_key) — different key.
-- The result is a sequential scan of every upload session ever written on the
-- creator's first-blocking-step path, growing linearly with platform lifetime.
--
-- This index is the exact shape of the predicate (equality on "userId", range on
-- "createdAt"), so the count becomes an index-only range scan bounded to one
-- user's rows for the current day.
--
-- Scope: read-only. No RPC body, RLS policy or grant is touched, and the rows
-- returned by the cap check are unchanged — the same rows, read faster.
--
-- Apply via Supabase SQL editor / MCP. NOT safe for prisma db push.
--
-- Lock note: plain CREATE INDEX takes a SHARE lock that blocks writes to
-- VideoUpload for the duration of the build. The table only ever receives a few
-- rows per second at platform scale, so the build is short; it is written this
-- way (rather than CONCURRENTLY) because CONCURRENTLY cannot run inside a
-- transaction block and migrations here are applied through the SQL editor.

create index if not exists "VideoUpload_user_created_idx"
  on public."VideoUpload" ("userId", "createdAt");

-- Rollback:
--   drop index if exists public."VideoUpload_user_created_idx";