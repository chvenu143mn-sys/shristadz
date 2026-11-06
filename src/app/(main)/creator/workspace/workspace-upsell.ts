/** Free-tier upsell rule for the creator workspace. */
export const FREE_PLAN = "FREE";
export function showFreeUpsell(plan: string): boolean {
  return plan === FREE_PLAN;
}
