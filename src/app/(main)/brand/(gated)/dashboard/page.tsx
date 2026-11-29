import { noindexMetadata } from "@/lib/seo";

import { BrandDashboardClient } from "./BrandDashboardClient";

export const dynamic = "force-dynamic";

export const metadata = noindexMetadata("Brand dashboard");

export default async function BrandDashboardPage() {
  // Auth, BRAND role and the brand-features flag are all enforced by the
  // (gated) layout; re-checking here only added a second gate whose bare
  // redirect could drop the return path.
  return <BrandDashboardClient />;
}
