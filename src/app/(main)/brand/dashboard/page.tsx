import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/session";
import { getAccountPaths } from "@/lib/account-paths";
import { BrandDashboardClient } from "./BrandDashboardClient";

export const dynamic = "force-dynamic";

export default async function BrandDashboardPage() {
  const user = await getCurrentUser();
  if (!user) redirect("/login");

  const paths = await getAccountPaths(user.id);
  if (paths.role !== "BRAND") redirect("/settings");

  return <BrandDashboardClient />;
}
