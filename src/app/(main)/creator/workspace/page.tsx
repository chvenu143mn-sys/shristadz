import { getCurrentUser } from "@/lib/session";
import { redirect } from "next/navigation";
import { getSubscription, getRemainingVideoQuota, entitlementsFor } from "@/lib/entitlements";
import { StudioOverview } from "./StudioOverview";

export const dynamic = "force-dynamic";

export default async function WorkspaceOverviewPage() {
  const user = await getCurrentUser();
  if (!user) redirect("/login");

  const subscription = await getSubscription(user.id);
  const quota = await getRemainingVideoQuota(user.id, subscription);
  const entitlements = entitlementsFor(subscription);

  return (
    <StudioOverview
      entitlements={entitlements}
      quota={quota}
      subscription={{ plan: subscription.plan, status: subscription.status }}
    />
  );
}
