-- SP2 CTRL-BUG-001/PERF-019: saved_product_alerts client-contract columns
-- Pre-validated (read-only, safe runner): "ProductLink".id and
-- saved_product_alerts.product_link_id are BOTH text (FK type-safe), table
-- has 0 rows (no orphan risk), no existing target_price column, no FK yet.

ALTER TABLE public.saved_product_alerts ADD COLUMN IF NOT EXISTS target_price text;

CREATE INDEX IF NOT EXISTS idx_saved_alerts_user_created
  ON public.saved_product_alerts (user_id, created_at DESC);

ALTER TABLE public.saved_product_alerts
  ADD CONSTRAINT fk_saved_alerts_product_link
  FOREIGN KEY (product_link_id) REFERENCES public."ProductLink"(id)
  ON DELETE CASCADE;
