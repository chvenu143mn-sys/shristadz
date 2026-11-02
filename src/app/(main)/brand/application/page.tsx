import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/session";
import { createClient } from "@/lib/supabase/server";
import { brandState, getAccountPaths } from "@/lib/account-paths";
import { hasCreatorCapability } from "@/lib/entitlements";
import { BrandApplicationClient, type BrandApplicationView } from "./BrandApplicationClient";

export const dynamic = "force-dynamic";

type SearchParams = { view?: string };

type Category = { id: string; slug: string; name: string };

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

  const { data: categoriesData, error: categoriesError } = await supabase.from("Category").select("id, slug, name").order("name");
  const categories: Category[] = categoriesError ? [] : (Array.isArray(categoriesData) ? categoriesData : []);

  return (
    <BrandApplicationClient
      view={view}
      application={application}
      email={user.email}
      categories={categories}
      initial={{
        brandRow,
        creatorCapability,
        rejectionReason: paths.brandApplication?.rejectionReason ?? null,
        brandProfileComplete: paths.brandProfileComplete,
      }}
    />
  );
}
