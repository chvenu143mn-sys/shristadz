import { redirect } from "next/navigation";
import { headers } from "next/headers";
import { getCurrentUser } from "@/lib/session";
import { getFlowState, enforceFlow } from "@/lib/flow/server";
import { entitlementsFor, getRemainingVideoQuota, getSubscription, hasCreatorCapability } from "@/lib/entitlements";
import CreatorWorkspaceClient from "./CreatorWorkspaceClient";

export const dynamic = "force-dynamic";

export default async function CreatorWorkspacePage() {
  const pathname = (await headers()).get("x-pathname") ?? "/creator/workspace";

  // Resolver first: a creator whose subscription lapsed is sent to Plan &
  // Billing, and a creator who has not finished setup is sent to /creator/setup.
  // Both destinations come from the canonical state machine, so this page can
  // never bounce back and forth with them.
  await enforceFlow(pathname);

  const state = await getFlowState();
  if (state.status === "UNAUTHENTICATED") redirect(`/login?redirect=${encodeURIComponent(pathname)}`);

  const user = await getCurrentUser();
  if (!user) redirect(`/login?redirect=${encodeURIComponent(pathname)}`);

  // A normal account has no workspace; /become-creator is its single entry.
  if (!(await hasCreatorCapability(user.id, state.role))) redirect("/become-creator");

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
      creatorSetupComplete={state.creatorSetupComplete}
    />
  );
}
