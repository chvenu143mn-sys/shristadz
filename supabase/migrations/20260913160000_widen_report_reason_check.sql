-- 20260913160000_widen_report_reason_check.sql
-- Report submit 500 (2026-09-13): live Report_reason_check allowed only
-- spam/scam/inappropriate/copyright/other while the rebuilt UI ships the
-- full 13-reason REPORT_REASONS list — every other pick violated the
-- constraint and POST /api/reports returned "Failed to submit report".
-- Apply via Supabase SQL editor / MCP. NOT safe for prisma db push.

alter table public."Report" drop constraint if exists "Report_reason_check";

alter table public."Report" add constraint "Report_reason_check"
  check (
    length(reason) >= 1 and length(reason) <= 100 and lower(reason) = any (array[
      'spam','inappropriate','harassment','hate_speech','violence','sexual',
      'misinformation','scam','copyright','impersonation','self_harm','illegal','other'
    ])
  );
