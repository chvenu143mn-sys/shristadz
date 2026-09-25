import { headers } from "next/headers";
import { getCurrentUser } from "@/lib/session";
import { getUserSubscriptionStatus } from "@/lib/razorpay";
import { enforceFlow, getFlowState } from "@/lib/flow/server";
import { isCreatorRole } from "@/lib/flow/state";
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

export default async function BillingPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  // The resolver owns access here: a signed-in user with required onboarding
  // outstanding is sent to onboarding (not to /login, which is what the old
  // `if (!user) redirect("/login")` degraded into whenever the profile read
  // returned null), and a lapsed creator is kept here on purpose.
  const pathname = (await headers()).get("x-pathname") ?? "/settings/billing";
  await enforceFlow(pathname);

  const [user, state, params] = await Promise.all([
    getCurrentUser(),
    getFlowState(),
    searchParams,
  ]);
  if (!user) {
    const { redirect } = await import("next/navigation");
    redirect(`/login?redirect=${encodeURIComponent(pathname)}`);
  }

  const intentParam = params.intent;
  const intent = intentParam === "creator" ? "creator" : null;

  const [subscription, config] = await Promise.all([
    getSubscription(user!.id),
    getPricingConfig(),
  ]);
  const entitlements = entitlementsFor(subscription);

  // Both reads below are INFORMATIVE, not load-bearing: usage counters and the
  // pending-checkout flag exist only to decorate this page. A missing column or
  // an unreadable counter must degrade to "none recorded" — it must never 500
  // the one page whose job is to sell the plan.
  let quota = { used: 0, limit: entitlements.videoLimit, remaining: entitlements.videoLimit };
  try {
    quota = await getRemainingVideoQuota(user!.id);
  } catch (err) {
    console.error("[billing] quota read failed:", err instanceof Error ? err.message : String(err));
  }

  let pendingCheckout: { planId: string | null; since: string | null } | null = null;
  try {
    const dbStatus = await getUserSubscriptionStatus(user!.id);
    pendingCheckout = dbStatus.pendingSubscriptionId
      ? {
          planId: dbStatus.pendingPlanId,
          since: dbStatus.pendingSinceAt,
        }
      : null;
  } catch (err) {
    console.error("[billing] pending-checkout read failed:", err instanceof Error ? err.message : String(err));
  }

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

  // The client will call /api/billing/checkout to get a checkout URL.
  // The server resolves the plan from the server-side catalog so the
  // client can never influence the price or plan_id.
  const links = {
    PRO: process.env.RAZORPAY_LINK_PRO ?? null,
    ELITE: process.env.RAZORPAY_LINK_ELITE ?? null,
  };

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
      intent={intent}
      isCreator={isCreatorRole(state.role)}
      creatorSetupComplete={state.creatorSetupComplete}
      pendingCheckout={pendingCheckout}
    />
  );
}
