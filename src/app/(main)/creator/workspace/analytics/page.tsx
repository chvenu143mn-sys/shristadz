import { noindexMetadata } from "@/lib/seo";

import { getCurrentUser } from "@/lib/session";
import { redirect } from "next/navigation";
import {
  getRemainingVideoQuota,
  entitlementsFor,
  subscriptionFromPlanRow,
} from "@/lib/entitlements";
import { getFlowState } from "@/lib/flow/server";
import { WorkspaceAnalytics } from "../WorkspaceAnalytics";
import { colors as C, radius as R } from "@/design-system";

export const dynamic = "force-dynamic";

const preview = process.env.NEXT_PUBLIC_ANALYTICS_PREVIEW === "true";

export const metadata = noindexMetadata("Studio analytics");

export default async function WorkspaceAnalyticsPage() {
  const user = await getCurrentUser();
  if (!user) redirect("/login");

  // Reuse the plan + quota the flow gate already resolved instead of reading
  // the same two rows a second time (see the note in ./page.tsx).
  const flow = await getFlowState();
  const subscription = subscriptionFromPlanRow(flow.plan, flow.planStatus);
  const entitlements = entitlementsFor(subscription);
  const quota = flow.quota ?? (await getRemainingVideoQuota(user.id, subscription));

  if (!entitlements.analytics && !preview) {
    return (
      <div style={{ background: C.surface, border: `1px solid ${C.line}`, borderRadius: R.rlg, padding: 40, textAlign: "center" }}>
        <p style={{ margin: 0, fontSize: 19, fontWeight: 700, color: C.ink }}>Analytics are a paid-plan feature</p>
        <p style={{ margin: "6px 0 0", fontSize: 14, color: C.ink3 }}>
          The Creator Silver plan unlocks views, traffic sources and per-video performance.
        </p>
      </div>
    );
  }

  return <WorkspaceAnalytics quota={quota} subscription={subscription} allVideos />;
}
