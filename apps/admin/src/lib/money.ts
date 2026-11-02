/**
 * Paise <-> rupee conversion for the admin pricing console.
 *
 * Prices are stored in paise everywhere (AppSetting `pricing_config`, and the
 * canonical figures in src/lib/plan-presentation.ts). The console edits them as
 * plain rupee numbers in a text input, so it needs both directions of the same
 * conversion in one place.
 *
 * The rounding rule MUST stay `Math.round(paise / 100)`  -  identical to
 * `rupees()` in src/lib/plan-presentation.ts  -  or an admin sees one price and a
 * customer is charged another. money.test.ts pins both directions.
 *
 * These two functions used to be private to the pricing page; they are not a
 * copy of `formatPrice` in src/utils/format.ts, which formats a rupee AMOUNT for
 * display and is the wrong shape for a controlled numeric input.
 */
export function toRupees(paise?: number | null): string {
  if (paise === null || paise === undefined) return "";
  return String(Math.round(paise / 100));
}

export function toPaise(value: string): number | null {
  const n = Number(value.replace(/[^\d.]/g, ""));
  if (!Number.isFinite(n)) return null;
  return Math.round(n * 100);
}