-- Add admin moderation fields to Report table
-- Apply via Supabase SQL editor

ALTER TABLE public."Report"
ADD COLUMN IF NOT EXISTS admin_note text,
ADD COLUMN IF NOT EXISTS reviewed_by uuid REFERENCES public."User"(id),
ADD COLUMN IF NOT EXISTS reviewed_at timestamptz;

CREATE INDEX IF NOT EXISTS "Report_reviewed_at_idx" ON public."Report" (reviewed_at DESC);
CREATE INDEX IF NOT EXISTS "Report_reporter_created_idx" ON public."Report" ("reporterId", "createdAt" DESC);
CREATE INDEX IF NOT EXISTS "Report_profileId_idx" ON public."Report" ("profileId");
CREATE INDEX IF NOT EXISTS "Report_creatorId_idx" ON public."Report" ("creatorId");
CREATE INDEX IF NOT EXISTS "Report_commentId_idx" ON public."Report" ("commentId");
CREATE INDEX IF NOT EXISTS "Report_messageId_idx" ON public."Report" ("messageId");

-- RLS policies for Report table
ALTER TABLE public."Report" ENABLE ROW LEVEL SECURITY;

-- Users can read their own reports
DROP POLICY IF EXISTS report_read_own ON public."Report";
CREATE POLICY report_read_own ON public."Report"
FOR SELECT USING (auth.uid() = "reporterId");

-- Admins can read all reports
DROP POLICY IF EXISTS report_admin_read ON public."Report";
CREATE POLICY report_admin_read ON public."Report"
FOR SELECT USING (public.is_admin());

-- Users can insert reports
DROP POLICY IF EXISTS report_insert_own ON public."Report";
CREATE POLICY report_insert_own ON public."Report"
FOR INSERT WITH CHECK (auth.uid() = "reporterId");

-- Only service_role and admins can update reports
DROP POLICY IF EXISTS report_admin_update ON public."Report";
CREATE POLICY report_admin_update ON public."Report"
FOR UPDATE USING (public.is_admin());

-- Grant permissions
GRANT SELECT, INSERT ON public."Report" TO authenticated;
GRANT SELECT, UPDATE ON public."Report" TO service_role;