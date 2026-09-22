import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/session";
import { getSubscription, getRemainingVideoQuota, entitlementsFor } from "@/lib/entitlements";
import BecomeCreatorClient from "./BecomeCreatorClient";

export const dynamic = "force-dynamic";

export default async function BecomeCreatorPage() {
  const user = await getCurrentUser();
  if (!user) redirect("/login?redirect=/become-creator");

  const [subscription, quota] = await Promise.all([
    getSubscription(user.id),
    getRemainingVideoQuota(user.id),
  ]);
  const entitlements = entitlementsFor(subscription);

  if (user.role === "CREATOR") {
    redirect("/creator/workspace");
  }

  return (
    <BecomeCreatorClient
      subscription={subscription}
      entitlements={entitlements}
      quota={quota}
    />
  );
}
