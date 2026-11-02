import type { Metadata } from "next";
import { redirect } from "next/navigation";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Become a creator",
  description: "Apply to become a Getnayi creator.",
  robots: { index: false, follow: false },
};

/**
 * LEGACY ENTRY POINT  -  kept for back-compat links.
 *
 * The creator journey now lives on /settings/billing (unified "Creator & billing"
 * page, see BillingClient). Any deep link to /become-creator is forwarded there
 * with intent=creator so the pricing surface shows the creator framing.
 */
export default async function BecomeCreatorPage() {
  redirect("/settings/billing?intent=creator");
}
