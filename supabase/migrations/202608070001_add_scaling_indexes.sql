-- Add scaling indexes for hot query paths (comment sheets, notifications,
-- product links, report filters) plus trigram indexes for ILIKE search.
-- Idempotent: safe to re-run in the Supabase SQL editor or via supabase db push.

CREATE EXTENSION IF NOT EXISTS pg_trgm;

CREATE INDEX IF NOT EXISTS "Comment_videoId_idx" ON "Comment" ("videoId");
CREATE INDEX IF NOT EXISTS "Notification_userId_idx" ON "Notification" ("userId");
CREATE INDEX IF NOT EXISTS "ProductLink_videoId_idx" ON "ProductLink" ("videoId");
CREATE INDEX IF NOT EXISTS "Report_videoId_idx" ON "Report" ("videoId");
CREATE INDEX IF NOT EXISTS "Report_status_idx" ON "Report" ("status");

CREATE INDEX IF NOT EXISTS "Video_title_trgm_idx" ON "Video" USING gin (title gin_trgm_ops);
CREATE INDEX IF NOT EXISTS "Video_description_trgm_idx" ON "Video" USING gin (description gin_trgm_ops);
CREATE INDEX IF NOT EXISTS "User_username_trgm_idx" ON "User" USING gin (username gin_trgm_ops);
CREATE INDEX IF NOT EXISTS "User_name_trgm_idx" ON "User" USING gin (name gin_trgm_ops);
CREATE INDEX IF NOT EXISTS "ProductLink_title_trgm_idx" ON "ProductLink" USING gin (title gin_trgm_ops);
