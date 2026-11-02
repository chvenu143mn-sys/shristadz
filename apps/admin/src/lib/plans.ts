/**
 * The plan ladder, in one place for the admin app.
 *
 * The union used to be re-declared three times here  -  a local `PlanId` in the
 * pricing console, a validation Set in /api/users, and an inline array in the
 * users panel  -  so the panel could offer a plan its own API rejected. Deriving
 * the type from the list makes that unrepresentable.
 *
 * Keep in step with src/lib/entitlements/types.ts (PLAN_ORDER): the two apps
 * have separate tsconfig roots, so `plan-parity.test.ts` on the main side is
 * what fails when they drift.
 */
export const PLAN_ORDER = ["FREE", "PRO", "GOLD", "ELITE"] as const;

export type PlanId = (typeof PLAN_ORDER)[number];

/** Runtime membership set for validation. Feed it to `isInSet` from ./validate. */
export const PLAN_IDS: ReadonlySet<string> = new Set<string>(PLAN_ORDER);

export function isPlanId(value: unknown): value is PlanId {
  return typeof value === "string" && PLAN_IDS.has(value);
}