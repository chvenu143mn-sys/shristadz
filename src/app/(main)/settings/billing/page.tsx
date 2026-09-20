import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/session";
import {
  getSubscription,
  getRemainingVideoQuota,
  entitlementsFor,
  planEntitlements,
  type PlanId,
} from "@/lib/entitlements";
import { getPricingConfig } from "@/lib/pricing-config";
import { STANDARD_PRICE_PAISE, toPlanOffer, type PlanOffer } from "@/lib/plan-presentation";
import BillingClient from "./BillingClient";

export const dynamic = "force-dynamic";

const PLAN_ORDER: PlanId[] = ["FREE", "PRO", "ELITE"];

export default async function BillingPage() {
  const user = await getCurrentUser();
  if (!user) redirect("/login");

  const [subscription, quota, config] = await Promise.all([
    getSubscription(user.id),
    getRemainingVideoQuota(user.id),
    getPricingConfig(),
  ]);
  const entitlements = entitlementsFor(subscription);

  // Limits are authoritative from PLAN_ENTITLEMENTS. Names, prices, badges and
  // summaries are display config. Merging here keeps the two concerns separate
  // so marketing copy can never silently disagree with what the upload gate
  // enforces.
  const plans: PlanOffer[] = PLAN_ORDER.map((id) => {
    const override = config.plans.find((p) => p.id === id);
    const standard = STANDARD_PRICE_PAISE[id];

    const pricePaise =
      override?.pricePaise !== undefined ? override.pricePaise : id === "FREE" ? 0 : standard;
    const wasPricePaise =
      override?.wasPricePaise !== undefined ? override.wasPricePaise : null;

    const offer = toPlanOffer({
      id,
      entitlements: planEntitlements(id),
      pricePaise,
      wasPricePaise,
      annualPricePaise: override?.annualPricePaise ?? null,
      annualWasPricePaise: override?.annualWasPricePaise ?? null,
    });

    return {
      ...offer,
      nameOverride: override?.name,
      cadence: override?.cadence ?? offer.cadence,
      summary: override?.summary,
      badge: override?.badge ?? null,
      extraFeatures: override?.extraFeatures ?? [],
      visible: override?.visible !== false,
    };
  }).filter((p) => p.visible !== false);

  // Subscription links are created in the Razorpay dashboard. They are public
  // URLs (not secrets) but are still read server-side and passed as props so
  // nothing payment-related is baked into the client bundle.
  const links = {
    PRO: process.env.RAZORPAY_LINK_PRO ?? null,
    ELITE: process.env.RAZORPAY_LINK_ELITE ?? null,
  };

  // Annual links are separate Razorpay plans; empty means the yearly cycle is
  // simply not purchasable, and the switcher hides itself when no plan has one.
  const annualLinks = {
    PRO: process.env.RAZORPAY_LINK_PRO_ANNUAL ?? null,
    ELITE: process.env.RAZORPAY_LINK_ELITE_ANNUAL ?? null,
  };

  // A lapsed payment needs a way OUT, not just a status label. This is the
  // difference between a churned subscriber and a recovered one.
  const dunning =
    subscription.status === "PAST_DUE"
      ? {
          /** Where the user goes to retry payment / update the mandate. */
          retryUrl: process.env.RAZORPAY_UPDATE_LINK ?? links.PRO,
          supportEmail: process.env.SUPPORT_EMAIL ?? "support@getnayi.com",
        }
      : null;

  return (
    <BillingClient
      plan={subscription.plan}
      status={subscription.status}
      renewsAt={subscription.renewsAt}
      entitlements={entitlements}
      quota={quota}
      links={links}
      annualLinks={annualLinks}
      dunning={dunning}
      plans={plans}
      config={config}
    />
  );
}
