import { redirect } from "next/navigation";
import { requireAuthOrRedirect } from "@/lib/routes";
import { getAccountPaths } from "@/lib/account-paths";
import { createClient } from "@/lib/supabase/server";
import { getBrandFeaturesEnabled } from "@/lib/brand-features";

export const dynamic = "force-dynamic";

/**
 * Console side of /brand. The public brand profile (`/brand/[id]`) and the
 * application form live OUTSIDE this group on purpose: gating them would hide
 * a brand page from logged-out buyers.
 */
export default async function BrandConsoleLayout({ children }: { children: React.ReactNode }) {
  const user = await requireAuthOrRedirect();

  const paths = await getAccountPaths(user.id);
  if (paths.role !== "BRAND") redirect("/settings");

  const supabase = await createClient();
  if (!(await getBrandFeaturesEnabled(supabase))) redirect("/settings");

  return <>{children}</>;
}
