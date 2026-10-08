-- SP2 Task 18 (PERF-011 index half, PERF-013 index half) — evidence first.
-- Live row counts at apply time (pg_class): "Follow"=2, "Video"=11, "Report"=7
--   => plain CREATE INDEX, no CONCURRENTLY (plan: >10k rows only).
-- Pre-apply EXPLAIN (ANALYZE): following-feed shape = Seq Scan, status filter
--   = Seq Scan, unfiltered recency = Seq Scan + quicksort — all consistent
--   with these tiny tables; indexes below are the documented/ensured baseline
--   for growth (post-apply EXPLAINs recorded in the campaign ledger).
-- Several of these indexes existed LIVE but in no migration (repo/DB drift,
--   flagged by PERF-011/PERF-013): IF NOT EXISTS makes the apply a no-op on
--   this project and makes a fresh database match production.
-- PERF-013's (followerId, followingId) composite needed by the following
--   feed ALREADY exists as the Follow unique constraint
--   ("Follow_followerId_followingId_key") — not redeclared here (constraint
--   lives in the pre-migration schema baseline). Plan's literal
--   (followeeId, followerId) has no such column — real columns used.

-- "who follows me" / profile follow-state lookups (reverse direction of the
-- unique composite; live def: plain btree on followingId).
CREATE INDEX IF NOT EXISTS idx_follow_following
  ON public."Follow" ("followingId");

-- PERF-011 admin counts + status-filtered listings; declared byte-identical
-- to the live index (ASC — scans backward for ORDER BY "createdAt" DESC).
CREATE INDEX IF NOT EXISTS "Video_status_createdAt_idx"
  ON public."Video" (status, "createdAt");

-- Unfiltered admin recency listing: the existing partial indexes
-- ("Video_createdAt_id_idx" / "Video_feed_createdAt_id_idx") are
-- WHERE status='PUBLISHED' and do NOT cover DRAFT/PROCESSING/FAILED rows.
CREATE INDEX IF NOT EXISTS "Video_createdAt_idx"
  ON public."Video" ("createdAt" DESC);

-- Task 4 admin report queue filter+sort — live def: (status, createdAt DESC).
CREATE INDEX IF NOT EXISTS idx_report_status_created
  ON public."Report" (status, "createdAt" DESC);
