CREATE INDEX CONCURRENTLY IF NOT EXISTS ""User""_email_idx ON User(email);
CREATE INDEX CONCURRENTLY IF NOT EXISTS Video_created_at_idx ON Video(created_at DESC);
CREATE INDEX CONCURRENTLY IF NOT EXISTS Follow_follower_idx ON "Follow"(followerId);
CREATE INDEX CONCURRENTLY IF NOT EXISTS Follow_target_idx ON "Follow"(followingId);
-- Performance optimization indexes for Getnayi
-- Added: 2026-08-08 00:43:12

-- User table indexes (for auth lookups)
CREATE INDEX IF NOT EXISTS idx_user_email ON "User"(email);
CREATE INDEX IF NOT EXISTS idx_user_username ON "User"(username);

-- Video table indexes (for feed pagination and filtering)
CREATE INDEX IF NOT EXISTS idx_video_created_at ON Video(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_video_category ON Video(categoryId);
CREATE INDEX IF NOT EXISTS idx_video_creator ON Video(creatorId);

-- Follow table indexes (for following/followers queries)
CREATE INDEX IF NOT EXISTS idx_follow_follower ON "Follow"(followerId);
CREATE INDEX IF NOT EXISTS idx_follow_target ON "Follow"(followingId);
CREATE INDEX IF NOT EXISTS idx_follow_unique ON "Follow"(followerId, followingId);

-- ProductLink indexes (for product search)
CREATE INDEX IF NOT EXISTS idx_product_title ON ProductLink(title);
