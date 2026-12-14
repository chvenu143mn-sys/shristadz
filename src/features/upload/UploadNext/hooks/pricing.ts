export function parsePriceInput(value: string): number | null {
  const cleaned = value.replace(/[₹,\s]/g, "");
  if (!/^[0-9]+(\.[0-9]{1,2})?$/.test(cleaned)) return null;
  const n = Number.parseFloat(cleaned);
  if (!Number.isFinite(n) || n < 0) return null;
  return n;
}

/**
 * Canonical amount for the publish payload. `POST /api/videos` validates prices
 * with a bare-amount regex, while the sheet accepts "1,299" and "₹1,299", so the
 * payload must not forward the raw input  -  it used to 400 only after the whole
 * upload had already run. Invalid input becomes "", which the server reports as
 * a missing price.
 */
export function normalizePriceInput(value: string): string {
  const n = parsePriceInput(value);
  return n == null ? "" : String(n);
}

export function discountPercent(mrp: string, price: string): number | null {
  const m = parsePriceInput(mrp);
  const p = parsePriceInput(price);
  if (m == null || p == null || m <= 0 || p >= m) return null;
  return Math.round(((m - p) / m) * 100);
}
