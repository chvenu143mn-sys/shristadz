import { noindexMetadata } from "@/lib/seo";

import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/session";
import { createClient } from "@/lib/supabase/server";
import { brandState, getAccountPaths } from "@/lib/account-paths";
import { hasCreatorCapability } from "@/lib/entitlements";
import { isMinorAccount } from "@/lib/minor-guard";
import { getBrandFeaturesEnabled } from "@/lib/brand-features";
import { colors as C, radius as R } from "@/design-system";
import { BrandApplicationClient, type BrandApplicationView } from "./BrandApplicationClient";

export const dynamic = "force-dynamic";

type SearchParams = { view?: string };

type Category = { id: string; slug: string; name: string };

export const metadata = noindexMetadata("Brand application");

export default async function BrandApplicationPage({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}) {
  const user = await getCurrentUser();
  if (!user) redirect("/login?redirect=%2Fbrand%2Fapplication");

  const params = await searchParams;
  const paths = await getAccountPaths(user.id);
  const brandRow = brandState(paths.role, paths.brandApplication, paths.brandProfileComplete);

  const supabase = await createClient();
  if (!(await getBrandFeaturesEnabled(supabase))) redirect("/settings");
  const { data, error } = await supabase.rpc("get_my_brand_application");
  if (error) console.error("[brand/application] get_my_brand_application failed:", error.message);
  const application = !error && Array.isArray(data) && data.length > 0 ? data[0] : null;

  let view: BrandApplicationView;
  if (paths.role === "SUSPENDED" || paths.role === "ADMIN") {
    view = "not-eligible";
  } else if (paths.role === "BRAND") {
    view = "approved";
  } else if (paths.brandApplication?.status === "PENDING") {
    view = "pending";
  } else if (paths.brandApplication?.status === "REJECTED") {
    view = "needs-changes";
  } else {
    view = params.view === "form" ? "form" : "intro";
  }

  const creatorCapability = view === "approved" ? await hasCreatorCapability(user.id, paths.role) : false;

  const isMinor = await isMinorAccount(supabase, user.id);

  const { data: categoriesData, error: categoriesError } = await supabase.from("Category").select("id, slug, name").order("name");
  const categories: Category[] = categoriesError ? [] : (Array.isArray(categoriesData) ? categoriesData : []);

  const VIEW_TITLE: Record<BrandApplicationView, string> = {
    intro: "Become a brand",
    form: "Apply to become a brand",
    pending: "Brand application under review",
    "needs-changes": "Application needs changes",
    approved: "Your brand is live",
    "not-eligible": "Brand application",
  };
  const statusChip =
    view === "pending"
      ? { label: "Under review", color: C.ink4 }
      : view === "needs-changes"
        ? { label: "Needs changes", color: C.save }
        : view === "approved"
          ? { label: "Active", color: C.success }
          : null;

  return (
    <div style={{ width: "100%", maxWidth: 960, margin: "0 auto", padding: "20px 20px 48px" }}>
      <h1 style={{ fontSize: 36, lineHeight: 1.15, fontWeight: 750, letterSpacing: "-0.025em", color: C.ink, margin: "0 0 12px" }}>
        {VIEW_TITLE[view]}
      </h1>
      {statusChip && (
        <span
          style={{
            display: "inline-flex",
            alignItems: "center",
            gap: 10,
            padding: "8px 16px",
            borderRadius: R.full,
            border: `1px solid ${C.lineStrong}`,
            fontSize: 14,
            fontWeight: 600,
            color: C.ink2,
            background: C.surface,
            marginBottom: 24,
          }}
        >
          <span aria-hidden style={{ width: 8, height: 8, borderRadius: R.full, background: statusChip.color }} />
          {statusChip.label}
        </span>
      )}
      <BrandApplicationClient
        view={view}
        application={application}
        email={user.email}
        categories={categories}
        isMinor={isMinor}
        initial={{
          brandRow,
          creatorCapability,
          rejectionReason: paths.brandApplication?.rejectionReason ?? null,
          brandProfileComplete: paths.brandProfileComplete,
        }}
      />
    </div>
  );
}
