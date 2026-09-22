import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/session";
import { getSubscription, getRemainingVideoQuota, entitlementsFor } from "@/lib/entitlements";
import CreatorWorkspaceClient from "./CreatorWorkspaceClient";

export const dynamic = "force-dynamic";

export default async function CreatorWorkspacePage() {
  const user = await getCurrentUser();
  if (!user) redirect("/login?redirect=/creator/workspace");

  if (user.role !== "CREATOR") {
    redirect("/become-creator");
  }

  const [subscription, quota] = await Promise.all([
    getSubscription(user.id),
    getRemainingVideoQuota(user.id),
  ]);
  const entitlements = entitlementsFor(subscription);

  return (
    <CreatorWorkspaceClient
      user={{
        id: user.id,
        username: user.username,
        name: user.name,
        image: user.image,
        role: user.role,
      }}
      entitlements={entitlements}
      quota={quota}
      subscription={subscription}
    />
  );
}
