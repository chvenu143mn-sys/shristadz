import { NextResponse, type NextRequest } from "next/server";
import { getFlowState } from "@/lib/flow/server";
import { resolveDestination } from "@/lib/flow/state";

export const dynamic = "force-dynamic";

/**
 * Client-visible projection of the canonical flow state.
 *
 * The boot layer uses this on cold start to (a) confirm the server-resolved
 * destination and (b) distinguish "still resolving" from "failed", so the
 * splash can never be the last thing a user sees. It exposes NO authoritative
 * mutation path  -  every field is read-only.
 *
 * CONTRACT: `error` must ALWAYS be a human-readable string (or null). The
 * boot layer renders it on screen; never attach raw exception/DB text here.
 */
export async function GET(request: NextRequest) {
  const path = new URL(request.url).searchParams.get("path") ?? "/feed";
  const state = await getFlowState();

  return NextResponse.json(
    {
      status: state.status,
      role: state.role,
      nextOnboardingStep: state.nextOnboardingStep,
      plan: state.plan,
      planStatus: state.planStatus,
      quota: state.quota,
      creatorSetupComplete: state.creatorSetupComplete,
      destination: resolveDestination(state, path),
      error: state.error ?? null,
    },
    { headers: { "Cache-Control": "no-store" } }
  );
}
