import { noindexMetadata } from "@/lib/seo";

import { headers } from "next/headers";
import { getCurrentUser } from "@/lib/session";
import { getUserSubscriptionStatus, isPendingCheckoutStale, resolveRazorpayPlan } from "@/lib/razorpay";
import { enforceFlow } from "@/lib/flow/server";
import {
  getSubscription,
  getRemainingVideoQuota,
  entitlementsFor,
  planEntitlements,
  hasCreatorCapability,
  PLAN_ORDER,
  type PlanId,
} from "@/lib/entitlements";
import { getPricingConfig } from "@/lib/pricing-config";
import {
  getAccountPaths,
  brandState,
  creatorPathState,
  canSeeBilling,
} from "@/lib/account-paths";
import { INTRO_OFFERS, STANDARD_PRICE_PAISE, toPlanOffer, type PlanOffer } from "@/lib/plan-presentation";
import { createClient } from "@/lib/supabase/server";
import { isMinorAccount } from "@/lib/minor-guard";
import { getBrandFeaturesEnabled } from "@/lib/brand-features";
import BillingClient from "./BillingClient";
import CreatorJourney from "@/features/settings/CreatorJourney";

export const dynamic = "force-dynamic";

export const metadata = noindexMetadata("Plan & billing");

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

  const [user, params] = await Promise.all([
    getCurrentUser(),
    searchParams,
  ]);
  if (!user) {
    const { redirect } = await import("next/navigation");
    redirect(`/login?redirect=${encodeURIComponent(pathname)}`);
  }

  const intentParam = params.intent;
  const intent = intentParam === "creator" ? "creator" : null;

  const [subscription, config, paths] = await Promise.all([
    getSubscription(user!.id),
    getPricingConfig(),
    getAccountPaths(user!.id),
  ]);
  const entitlements = entitlementsFor(subscription);

  // Both reads below are INFORMATIVE, not load-bearing: usage counters and the
  // pending-checkout flag exist only to decorate this page. A missing column or
  // an unreadable counter must degrade to "none recorded"  -  it must never 500
  // the one page whose job is to sell the plan.
  let quota = { used: 0, limit: entitlements.videoLimit, remaining: entitlements.videoLimit };
  try {
    quota = await getRemainingVideoQuota(user!.id, subscription);
  } catch (err) {
    console.error("[billing] quota read failed:", err instanceof Error ? err.message : String(err));
  }

  let pendingCheckout: { planId: string | null; since: string | null } | null = null;
  try {
    const dbStatus = await getUserSubscriptionStatus(user!.id);
    // A pending row past its checkout window is abandoned intent, not a live
    // payment page: never render the "checkout already in progress" notice for
    // it. The checkout and status routes clear the row itself.
    pendingCheckout =
      dbStatus.pendingSubscriptionId && !isPendingCheckoutStale(dbStatus.pendingSinceAt)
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

  // Purchase gating comes from the server catalog  -  links no longer decide
  // what is sellable. ELITE is invite-only: never self-serve.
  const purchasable = {
    FREE: { monthly: false, annual: false },
    PRO: {
      monthly: resolveRazorpayPlan("PRO", "monthly") !== null,
      annual: resolveRazorpayPlan("PRO", "annual") !== null,
    },
    GOLD: {
      monthly: resolveRazorpayPlan("GOLD", "monthly") !== null,
      annual: resolveRazorpayPlan("GOLD", "annual") !== null,
    },
    ELITE: { monthly: false, annual: false },
  } satisfies Record<PlanId, { monthly: boolean; annual: boolean }>;

  const introHints = {
    FREE: null,
    PRO: process.env.RAZORPAY_OFFER_SILVER_INTRO ? (INTRO_OFFERS.PRO ?? null) : null,
    GOLD: process.env.RAZORPAY_OFFER_GOLD_INTRO ? (INTRO_OFFERS.GOLD ?? null) : null,
    ELITE: null,
  } satisfies Record<PlanId, { firstPaise: number; thenPaise: number } | null>;

  // Kept only for the dunning retry fallback below  -  never passed to the
  // client, which resolves sellability from the server catalog instead.
  const links = {
    PRO: process.env.RAZORPAY_LINK_PRO ?? null,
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

  // Purchasing access. `paths` and `isCreator` come from the same account
  // contract the settings page uses, so the nav entry and this route agree on
  // who is allowed in. Unapproved visitors are NOT redirected away  -  the route
  // is also the creator-application landing page (?intent=creator)  -  they get
  // the checklist and read-only plan detail instead of a checkout.
  const isCreator = await hasCreatorCapability(user!.id, paths.role);
  const approved = canSeeBilling({
    role: paths.role,
    creatorCapability: isCreator,
    brandApplication: paths.brandApplication,
  });

  // Server-computed under-18 flag. The creator/checkout forms gate on it and
  // need the guardian checkbox to render deterministically — independent of
  // the async /api/me consent-provider read.
  const supabase = await createClient();
  const isMinor = await isMinorAccount(supabase, user!.id);
  const brandEnabled = await getBrandFeaturesEnabled(supabase);

  // The checklist shown first to an unapproved visitor: their real application
  // state for each path, straight from the account contract.
  const application = {
    creator: creatorPathState({
      role: paths.role,
      capability: isCreator,
      latestApplication: paths.creatorApplication,
    }),
    brand: brandState(paths.role, paths.brandApplication, paths.brandProfileComplete),
  };

  // The creator journey is a distinct, premium surface: apply → review →
  // plan (Free entry / paid upgrades). Non-creator intents keep BillingClient.
  if (intent === "creator") {
    return (
      <CreatorJourney
        subscription={subscription}
        quota={quota}
        plans={plans}
        approved={approved}
        creatorPath={application.creator}
        isCreator={isCreator}
        isMinor={isMinor}
        prefill={{ name: user!.name ?? null, email: user!.email }}
      />
    );
  }

  return (
    <BillingClient
      subscription={subscription}
      entitlements={entitlements}
      quota={quota}
      plans={plans}
      purchasable={purchasable}
      introHints={introHints}
      prefill={{ name: user!.name ?? null, email: user!.email }}
      isMinor={isMinor}
      brandHidden={!brandEnabled}
      config={{
        eyebrow: config.eyebrow,
        headline: config.headline,
        subhead: config.subhead,
        ctaLabel: config.ctaLabel,
        targetPlan: config.targetPlan,
        ctaReassurance: config.ctaReassurance,
        defaultCycle: config.defaultCycle,
        annualNote: config.annualNote,
      }}
      intent={intent}
      isCreator={isCreator}
      approved={approved}
      application={application}
      pendingCheckout={pendingCheckout}
      dunning={dunning}
    />
  );
}
