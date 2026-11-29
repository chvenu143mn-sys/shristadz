import { noindexMetadata } from "@/lib/seo";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { createAdminClient } from "@/lib/supabase/admin";
import { getFlowState, enforceFlow } from "@/lib/flow/server";
import CreatorSetupClient from "./CreatorSetupClient";
import "@/features/auth/auth.css";

export const dynamic = "force-dynamic";

type CategoryRow = { id: string; name: string };

/**
 * CREATOR SETUP  -  the step that was missing between "subscribed" and "workspace".
 *
 * Before this, a creator who paid landed on the workspace with no profile and no
 * indication of what to do next; the plan/billing surface and the creator area
 * never referenced each other. This page is the single home for creator
 * onboarding and is reached through the canonical resolver
 * (CREATOR_SETUP_REQUIRED -> /creator/setup).
 */

export const metadata = noindexMetadata("Creator setup");

export default async function CreatorSetupPage() {
  const pathname = (await headers()).get("x-pathname") ?? "/creator/setup";
  await enforceFlow(pathname);

  const state = await getFlowState();

  // The RPC that this page calls is capability-gated (hasCreatorCapability:
  // CREATOR/ADMIN, or BRAND with an approved creator application). Accounts
  // without capability cannot complete the save, so don't show them the form.
  if (!state.canUpload) {
    redirect("/feed");
  }

  let categories: CategoryRow[] = [];
  try {
    const admin = createAdminClient();
    const { data } = await admin.from("Category").select("id, name").order("name");
    categories = (data as CategoryRow[] | null) ?? [];
  } catch (err) {
    console.error("[creator/setup] category read failed:", err instanceof Error ? err.message : String(err));
  }

  return (
    <CreatorSetupClient
      categories={categories}
      role={state.role ?? "USER"}
      plan={state.plan}
      planStatus={state.planStatus}
    />
  );
}
