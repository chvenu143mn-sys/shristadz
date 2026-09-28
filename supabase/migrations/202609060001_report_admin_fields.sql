-- Add admin moderation fields to Report table
-- NOTE: the RLS section that originally shipped with this file was never
-- applied and has since been superseded by correctly-cast policies
-- (reports_admin_all / reports_insert_own / reports_select_admin /
-- reports_select_own) — those already exist, so this migration is columns
-- and indexes only. reviewed_by is text, not uuid: User.id is text.

ALTER TABLE public."Report"
ADD COLUMN IF NOT EXISTS admin_note text,
ADD COLUMN IF NOT EXISTS reviewed_by text REFERENCES public."User"(id),
ADD COLUMN IF NOT EXISTS reviewed_at timestamptz;

CREATE INDEX IF NOT EXISTS "Report_reviewed_at_idx" ON public."Report" (reviewed_at DESC);
CREATE INDEX IF NOT EXISTS "Report_reporter_created_idx" ON public."Report" ("reporterId", "createdAt" DESC);
CREATE INDEX IF NOT EXISTS "Report_profileId_idx" ON public."Report" ("profileId");
CREATE INDEX IF NOT EXISTS "Report_creatorId_idx" ON public."Report" ("creatorId");
CREATE INDEX IF NOT EXISTS "Report_commentId_idx" ON public."Report" ("commentId");
CREATE INDEX IF NOT EXISTS "Report_messageId_idx" ON public."Report" ("messageId");

GRANT SELECT, INSERT ON public."Report" TO authenticated;
GRANT SELECT, UPDATE ON public."Report" TO service_role;
