-- 202611140006_attach_notification_dispatch_trigger.sql
--
-- Review remediation (2026-11-14, consolidated review, Doc 11 M-major):
--
-- `dispatch_push_on_notification()` has been defined across six migrations but
-- NEVER attached as a trigger on public."Notification". A fresh database
-- applying the full migration set would create the function and never fire
-- it — no notification would ever enter push_delivery_queue or reach
-- send-push. Attach the AFTER INSERT trigger here, idempotently.
--
-- Forward-only and idempotent: safe to re-run.

drop trigger if exists trg_notification_dispatch on public."Notification";

create trigger trg_notification_dispatch
  after insert on public."Notification"
  for each row
  execute function public.dispatch_push_on_notification();
