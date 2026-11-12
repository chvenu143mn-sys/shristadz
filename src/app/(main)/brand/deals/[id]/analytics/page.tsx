import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/session";
import { getAccountPaths } from "@/lib/account-paths";
import { PerDealAnalytics } from "./PerDealAnalytics";

export const dynamic = "force-dynamic";

export default async function PerDealAnalyticsPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const user = await getCurrentUser();
  if (!user) redirect("/login");

  const paths = await getAccountPaths(user.id);
  if (paths.role !== "BRAND") redirect("/settings");

  const { id } = await params;
  return <PerDealAnalytics dealId={id} />;
}
