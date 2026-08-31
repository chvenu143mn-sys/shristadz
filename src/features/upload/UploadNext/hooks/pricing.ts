export function parsePriceInput(value: string): number | null {
  const cleaned = value.replace(/[₹,\s]/g, "");
  if (!/^[0-9]+(\.[0-9]{1,2})?$/.test(cleaned)) return null;
  const n = Number.parseFloat(cleaned);
  if (!Number.isFinite(n) || n < 0) return null;
  return n;
}

export function discountPercent(mrp: string, price: string): number | null {
  const m = parsePriceInput(mrp);
  const p = parsePriceInput(price);
  if (m == null || p == null || m <= 0 || p >= m) return null;
  return Math.round(((m - p) / m) * 100);
}
