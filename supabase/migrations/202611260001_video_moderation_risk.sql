-- 202611260001_video_moderation_risk.sql
--
-- Phase 1 of the moderation rebuild: persist a deterministic risk assessment
-- for every upload so the review queue can be ordered by risk instead of by
-- raw recency, and so an adjudicated video keeps an explicit record of how it
-- was handled.
--
-- Nothing here changes who may publish. Uploads still land in PENDING and a
-- human still approves them; `riskScore` only prioritises the queue and
-- `moderationDecision` records why a row is where it is.
--
--   riskScore         0..100 deterministic score computed at publish
--   moderationDecision
--                     AUTO_PASS | AUTO_HELD | AUTO_DUPLICATE
--                     | MANUAL_APPROVED | MANUAL_REJECTED | MANUAL_REMOVED
--   moderationLabels  machine-readable signals, e.g. ["contact_info","spam"]
--   moderationReasons human-readable one-liners for the console
--   moderatedAt       when the last decision was recorded
--
-- Hand-applied via SQL editor / MCP (repo convention; no ORM push).

alter table public."Video"
  add column if not exists "riskScore" integer not null default 0,
  add column if not exists "moderationDecision" text,
  add column if not exists "moderationLabels" jsonb,
  add column if not exists "moderationReasons" text[] not null default '{}'::text[],
  add column if not exists "moderatedAt" timestamptz;

comment on column public."Video"."riskScore" is
  'Deterministic 0..100 moderation risk, computed at publish. Ordering hint only; never an auto-publish signal.';
comment on column public."Video"."moderationDecision" is
  'AUTO_PASS/AUTO_HELD/AUTO_DUPLICATE at publish, then MANUAL_APPROVED/MANUAL_REJECTED/MANUAL_REMOVED by an admin.';
comment on column public."Video"."moderationLabels" is
  'Machine-readable risk signals, e.g. ["contact_info", "duplicate_content"].';
comment on column public."Video"."moderationReasons" is
  'Human-readable explanations matching moderationLabels, shown in the admin queue.';
comment on column public."Video"."moderatedAt" is
  'When the last automated or manual moderation decision was recorded.';

-- Review queue ordering: risk first, then oldest first. Partial so the index
-- stays small on a platform with mostly published videos.
create index if not exists "idx_video_review_queue"
  on public."Video" ("status", "riskScore" desc, "createdAt" asc)
  where "status" in ('PENDING', 'FLAGGED');

-- Creator history is read at publish time (prior removals raise the score).
create index if not exists "idx_video_creator_status_created"
  on public."Video" ("creatorId", "status", "createdAt" desc);
