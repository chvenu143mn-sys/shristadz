-- Performance indexes for Getnayi
-- NOTE: Most indexes already existed (deployed in commit 40c149e "add scaling indexes").
-- This migration is only needed for fresh environments. It ensures the canonical
-- indexes exist and adds any that were missing from the earlier deploy.
--
-- The actual deployment already has these. See: supabase_execute_sql
--   SELECT indexname, tablename FROM pg_indexes WHERE schemaname='public'
-- for the authoritative list.

-- Auth lookups (User table)
CREATE INDEX IF NOT EXISTS "idx_user_email" ON "User"(email);
CREATE INDEX IF NOT EXISTS "idx_user_username" ON "User"(username);

-- Feed pagination / category-filter / creator videos
CREATE INDEX IF NOT EXISTS "idx_video_created_at" ON "Video"("createdAt" DESC);
CREATE INDEX IF NOT EXISTS "idx_video_category" ON "Video"("categoryId");
CREATE INDEX IF NOT EXISTS "idx_video_creator" ON "Video"("creatorId");
CREATE INDEX IF NOT EXISTS "idx_video_status_created" ON "Video"(status, "createdAt" DESC);

-- Follow graph lookups
CREATE INDEX IF NOT EXISTS "idx_follow_unique" ON "Follow"("followerId", "followingId");
CREATE INDEX IF NOT EXISTS "idx_follow_target" ON "Follow"("followingId");

-- Likes/saves/comments by video (for engagement stats)
CREATE INDEX IF NOT EXISTS "idx_like_video" ON "Like"("videoId");
CREATE INDEX IF NOT EXISTS "idx_save_video" ON "Save"("videoId");
CREATE INDEX IF NOT EXISTS "idx_comment_video" ON "Comment"("videoId");

-- Notification feed
CREATE INDEX IF NOT EXISTS "idx_notification_user" ON "Notification"("userId", "createdAt" DESC);

-- Product search
CREATE INDEX IF NOT EXISTS "idx_product_title" ON "ProductLink"(title);
