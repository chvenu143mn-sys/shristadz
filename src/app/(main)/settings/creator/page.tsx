import { noindexMetadata } from "@/lib/seo";

import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/session";
import { getFlowState } from "@/lib/flow/server";
import { CreatorTrustClient } from "./CreatorTrustClient";

export const dynamic = "force-dynamic";

export const metadata = noindexMetadata("Creator settings");

export default async function CreatorTrustPage() {
  const user = await getCurrentUser();
  if (!user) redirect("/login");

  // The Settings row is hidden for everyone else, so this is the direct-URL
  // guard - the same canonical predicate /upload enforces (CREATOR/ADMIN, or a
  // BRAND with an APPROVED creator application; plan is irrelevant).
  const flow = await getFlowState();
  if (!flow.canUpload) redirect("/become-creator");

  return <CreatorTrustClient />;
}
