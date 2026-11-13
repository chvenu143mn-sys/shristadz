import { redirect } from "next/navigation";
import { headers } from "next/headers";
import { getCurrentUser } from "@/lib/session";
import { getFlowState, enforceFlow } from "@/lib/flow/server";
import { getSubscription, hasCreatorCapability } from "@/lib/entitlements";
import { StudioShell } from "./StudioShell";

export const dynamic = "force-dynamic";

export default async function WorkspaceLayout({ children }: { children: React.ReactNode }) {
  const pathname = (await headers()).get("x-pathname") ?? "/creator/workspace";
  await enforceFlow(pathname);

  const state = await getFlowState();
  if (state.status === "UNAUTHENTICATED") redirect(`/login?redirect=${encodeURIComponent(pathname)}`);

  const user = await getCurrentUser();
  if (!user) redirect(`/login?redirect=${encodeURIComponent(pathname)}`);

  if (!(await hasCreatorCapability(user.id, state.role))) redirect("/become-creator");

  const subscription = await getSubscription(user.id);

  return (
    <StudioShell
      user={{ name: user.name, username: user.username, image: user.image }}
      plan={subscription.plan}
    >
      {children}
    </StudioShell>
  );
}
