import { noindexMetadata } from "@/lib/seo";

import { notFound } from "next/navigation";
import { requireAuthOrRedirect } from "@/lib/routes";
import { createClient } from "@/lib/supabase/server";
import { PerDealAnalytics } from "./PerDealAnalytics";

export const dynamic = "force-dynamic";

export const metadata = noindexMetadata("Deal analytics");

export default async function PerDealAnalyticsPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  // Auth + BRAND role + features flag come from the (gated) layout; the
  // ownership check below is the part only this page can do.
  const user = await requireAuthOrRedirect();
  const supabase = await createClient();

  const { id } = await params;

  // Validate ownership before the client mounts: the API route enforces the
  // same rule, but a non-owner must not reach a page that renders an
  // analytics shell for a deal they cannot read.
  const { data: deal, error: dealError } = await supabase
    .from("Deal")
    .select("id, brandId")
    .eq("id", id)
    .maybeSingle();

  if (dealError) {
    console.error("[brand deal analytics page] deal lookup failed:", dealError.message);
  }
  if (dealError || !deal) notFound();

  if (deal.brandId !== user.id) notFound();

  return <PerDealAnalytics dealId={id} />;
}
