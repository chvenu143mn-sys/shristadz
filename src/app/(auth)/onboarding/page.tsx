import { headers } from "next/headers";
import { getFlowState } from "@/lib/flow/server";
import { enforceFlow } from "@/lib/flow/server";
import OnboardingClient from "./OnboardingClient";
import "@/features/auth/auth.css";

export const dynamic = "force-dynamic";

/**
 * Onboarding is a server-enforced flow, not a client preference screen.
 *
 *  - a user who already finished is redirected to their canonical home, so a
 *    completed account can never be trapped here;
 *  - a user who has not finished is sent to the exact step they left off on, so
 *    an interrupted onboarding resumes instead of restarting.
 */
export default async function OnboardingPage() {
  const pathname = (await headers()).get("x-pathname") ?? "/onboarding";
  await enforceFlow(pathname);

  const state = await getFlowState();

  return (
    <OnboardingClient
      resumeStep={state.nextOnboardingStep ?? "welcome"}
      role={state.role ?? "USER"}
      currentUsername={state.username}
    />
  );
}
