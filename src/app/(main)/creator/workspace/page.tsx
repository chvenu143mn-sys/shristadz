import { noindexMetadata } from "@/lib/seo";

import { getCurrentUser } from "@/lib/session";
import { redirect } from "next/navigation";
import {
  getRemainingVideoQuota,
  entitlementsFor,
  subscriptionFromPlanRow,
} from "@/lib/entitlements";
import { getFlowState } from "@/lib/flow/server";
import { StudioOverview } from "./StudioOverview";

export const dynamic = "force-dynamic";

export const metadata = noindexMetadata("Creator studio");

export default async function WorkspaceOverviewPage() {
  const user = await getCurrentUser();
  if (!user) redirect("/login");

  // Plan, status and the monthly upload quota are all already resolved by the
  // flow gate (get_my_flow_state returns the plan columns from the same User
  // row, and the gate resolves the usage counter). This page used to issue
  // getSubscription() AND getRemainingVideoQuota() again on top of the layout's
  // own two reads - the same two rows, three times, in sequence, on the
  // critical path of every studio page load.
  const flow = await getFlowState();
  const subscription = subscriptionFromPlanRow(flow.plan, flow.planStatus);
  const entitlements = entitlementsFor(subscription);
  const quota = flow.quota ?? (await getRemainingVideoQuota(user.id, subscription));

  return (
    <StudioOverview
      entitlements={entitlements}
      quota={quota}
      subscription={{ plan: subscription.plan, status: subscription.status }}
    />
  );
}
