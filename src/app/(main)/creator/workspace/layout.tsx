import { redirect } from "next/navigation";
import { headers } from "next/headers";
import { getCurrentUser } from "@/lib/session";
import { getFlowState, enforceFlow } from "@/lib/flow/server";
import { StudioShell } from "./StudioShell";

export const dynamic = "force-dynamic";

export default async function WorkspaceLayout({ children }: { children: React.ReactNode }) {
  const pathname = (await headers()).get("x-pathname") ?? "/creator/workspace";
  await enforceFlow(pathname);

  const state = await getFlowState();
  if (state.status === "UNAUTHENTICATED") redirect(`/login?redirect=${encodeURIComponent(pathname)}`);

  const user = await getCurrentUser();
  if (!user) redirect(`/login?redirect=${encodeURIComponent(pathname)}`);

  // The flow gate already resolved creator capability for this request (it
  // reads the role column the predicate short-circuits on, and only a BRAND
  // pays a second query). Re-reading it here issued the SAME service-role
  // query again - a duplicated round trip on the critical path of every
  // studio page, on top of the one the layout already paid.
  if (!state.hasCreatorCapability) redirect("/become-creator");

  // The plan comes from the same `User` row `get_my_flow_state` already
  // returned, normalised exactly as getSubscription() would normalise it.
  // Reading the subscription again here was a third read of the same row.
  const plan = state.plan;

  return (
    <StudioShell
      user={{ name: user.name, username: user.username, image: user.image }}
      plan={plan}
    >
      {children}
    </StudioShell>
  );
}
