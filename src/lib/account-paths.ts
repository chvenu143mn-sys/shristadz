import "server-only";
import { getCurrentUser } from "@/lib/session";
import { createClient } from "@/lib/supabase/server";

export type ApplicationBrief = { status: string; rejectionReason?: string | null; createdAt?: string } | null;
export type AccountPaths = {
  intent: "CREATOR" | "BRAND" | null;
  role: string;
  brandApplication: ApplicationBrief;
  creatorApplication: ApplicationBrief;
  brandProfileComplete: boolean;
};
export type BrandPathState = "NOT_STARTED" | "PENDING" | "NEEDS_CHANGES" | "APPROVED_HOLDING"
  | "LEGACY_HOLDING" | "ACTIVE" | "SUSPENDED";
export type BrandPathRow = { state: BrandPathState; label: string; href?: string };
export type CreatorPathRow = {
  state: "NOT_STARTED" | "PENDING" | "NEEDS_CHANGES" | "ACTIVE" | "SUSPENDED";
  label: string;
  href?: string;
};

export function brandState(role: string, latest: ApplicationBrief, profileComplete: boolean): BrandPathRow {
  if (role === "SUSPENDED") return { state: "SUSPENDED", label: "Account suspended", href: undefined };
  if (role === "BRAND") {
    if (latest?.status === "APPROVED") {
      return profileComplete
        ? { state: "ACTIVE", label: "Active  -  Manage your brand", href: "/brand/manage" }
        : { state: "APPROVED_HOLDING", label: "Approved  -  Complete your brand profile", href: "/brand/application" };
    }
    // spec §10: role=BRAND with no application is legacy/admin-created  -  never
    // "Application Approved", never a fabricated row.
    return profileComplete
      ? { state: "ACTIVE", label: "Active  -  Manage your brand", href: "/brand/manage" }
      : { state: "LEGACY_HOLDING", label: "Brand account active  -  complete your brand profile", href: "/brand/application" };
  }
  if (!latest) return { state: "NOT_STARTED", label: "Not started  -  Become a Brand →", href: "/brand/application" };
  if (latest.status === "PENDING") return { state: "PENDING", label: "Application submitted  -  Pending review", href: "/brand/application" };
  return { state: "NEEDS_CHANGES", label: "Application needs changes  -  Review application →", href: "/brand/application" };
}

export function creatorPathState(input: {
  role: string; capability: boolean; latestApplication: ApplicationBrief;
}): CreatorPathRow {
  const { role, capability, latestApplication } = input;
  if (role === "SUSPENDED") return { state: "SUSPENDED", label: "Account suspended", href: undefined };
  if (capability) return { state: "ACTIVE", label: "Active", href: "/creator/workspace" };
  if (!latestApplication) return { state: "NOT_STARTED", label: "Not started", href: "/settings/billing?intent=creator" };
  if (latestApplication.status === "REJECTED") return { state: "NEEDS_CHANGES", label: "Needs changes", href: "/settings/billing?intent=creator" };
  return { state: "PENDING", label: "Pending review", href: "/settings/billing?intent=creator" };
}

export async function getAccountPaths(userId: string): Promise<AccountPaths> {
  const me = await getCurrentUser();
  if (!me || me.id !== userId) throw new Error("Account paths are self-only");
  const supabase = await createClient();
  const [{ data, error }, { data: complete, error: cErr }] = await Promise.all([
    supabase.rpc("get_my_account_paths"),
    supabase.rpc("brand_profile_complete", { p_user_id: userId }),
  ]);
  if (error) throw error;
  if (cErr) throw cErr;
  return { ...(data as Omit<AccountPaths, "brandProfileComplete">), brandProfileComplete: complete === true };
}

/**
 * The single answer to "may this account see the purchasing surface?"
 *
 * Plan & billing is not a public page  -  it sells a plan the buyer has to be
 * approved to use, so an unqualified visitor would otherwise be shown Buy
 * buttons for something they cannot activate. Two audiences qualify:
 *
 *  - an approved creator: the `hasCreatorCapability` predicate
 *    (role in {CREATOR, ADMIN} OR a BRAND with an APPROVED CreatorApplication);
 *  - an approved brand: role = BRAND, which spec §10 treats as operating
 *    whether or not an application row exists (legacy/admin-created accounts
 *    are never told to apply again), OR an APPROVED BrandApplication on any
 *    other role.
 *
 * Deliberately pure and synchronous: the settings nav and the billing route
 * both call this, so they can never drift apart and end up linking to a page
 * that refuses you, or hiding one you were allowed to open.
 */
export function canSeeBilling(input: {
  role: string;
  creatorCapability: boolean;
  brandApplication: ApplicationBrief;
}): boolean {
  if (input.creatorCapability) return true;
  if (input.role === "BRAND") return true;
  if (input.brandApplication?.status === "APPROVED") return true;
  return false;
}
