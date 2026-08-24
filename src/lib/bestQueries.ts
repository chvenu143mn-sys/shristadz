export const BEST_QUERIES = [
  "sunscreen-under-500",
  "lipstick-under-300",
  "moisturizer-under-1000",
  "serum-under-500",
  "cleanser-under-300",
  "foundation-under-1000",
  "shampoo-under-500",
  "perfume-under-1000",
] as const;

export type BestQuerySlug = (typeof BEST_QUERIES)[number];

export function parseBestSlug(slug: string): { category: string; price: number } | null {
  const m = slug.match(/^(.+)-under-(\d+)$/);
  if (!m) return null;
  const category = m[1] ?? "";
  const price = Number.parseInt(m[2] ?? "", 10);
  if (!category || !Number.isFinite(price) || price <= 0) return null;
  return { category, price };
}

export function formatCategoryLabel(category: string): string {
  return category
    .split("-")
    .map((w) => (w ? w.charAt(0).toUpperCase() + w.slice(1) : ""))
    .join(" ");
}

export function bestQueryIntro(categoryLabel: string, priceLabel: string): string {
  const lower = categoryLabel.toLowerCase();
  return (
    `You’re looking for the best ${lower} under ${priceLabel} — without the sponsored noise. ` +
    `On Getnayi, every ${lower} recommendation comes from real creator videos, not copy-pasted spec sheets. ` +
    `We surface only PUBLISHED videos where the creator actually tried the product and linked it, so you see texture, finish and wear in motion before you buy. ` +
    `Use the verdict tags (“Good for”, “Skip if”), check skin-type and concern filters, and compare prices at a glance. ` +
    `Under ${priceLabel}, you’ll find budget-friendly picks that keep the same vibe for kam daam — because great skin shouldn’t cost more than it should. ` +
    `Watch quick demos, read the creator’s honest disclosure, and jump to the store only when you’re sure. No checkout on Getnayi; you’ll complete your order on the original marketplace with clear affiliate disclosure. ` +
    `Start with the videos and products below and decide what’s worth your shelf.`
  );
}
