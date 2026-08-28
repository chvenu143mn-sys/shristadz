export function parseValue(priceStr: string | null, quantityStr: string | null): string | null {
  if (!priceStr || !quantityStr) return null;
  const price = Number(priceStr);
  if (!Number.isFinite(price) || price <= 0) return null;
  const m = quantityStr.match(/([\d.]+)\s*(ml|g|gm|gram|kg|ltr|pcs|pack)/i);
  if (!m) return null;
  const amt = Number(m[1]);
  if (!Number.isFinite(amt) || amt <= 0) return null;
  const per = price / amt;
  const unit = m[2].toLowerCase();
  if (unit === "ml" || unit === "g" || unit === "gm" || unit === "gram") return `₹${per.toFixed(1)} / ${unit === "gm" || unit === "gram" ? "g" : unit}`;
  return null;
}
