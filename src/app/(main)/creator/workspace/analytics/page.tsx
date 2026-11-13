import { getCurrentUser } from "@/lib/session";
import { redirect } from "next/navigation";
import { getSubscription, getRemainingVideoQuota, entitlementsFor } from "@/lib/entitlements";
import { WorkspaceAnalytics } from "../WorkspaceAnalytics";
import { colors as C, radius as R } from "@/design-system";

export const dynamic = "force-dynamic";

const preview = process.env.NEXT_PUBLIC_ANALYTICS_PREVIEW === "true";

export default async function WorkspaceAnalyticsPage() {
  const user = await getCurrentUser();
  if (!user) redirect("/login");

  const subscription = await getSubscription(user.id);
  const quota = await getRemainingVideoQuota(user.id, subscription);
  const entitlements = entitlementsFor(subscription);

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
