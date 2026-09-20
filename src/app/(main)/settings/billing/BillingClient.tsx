"use client";

import { useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  CalendarX,
  Check,
  ChevronDown,
  ChevronLeft,
  Minus,
  ShieldCheck,
  Smartphone,
  TrendingUp,
} from "lucide-react";
import type { Entitlements, PlanId, PlanStatus } from "@/lib/entitlements";
import {
  annualPerMonth,
  planDisplayName,
  rupees,
  type PlanOffer,
} from "@/lib/plan-presentation";
import type { BillingCycle, PricingConfig } from "@/lib/pricing-types";
import "@/features/settings/settings.css";

type BillingClientProps = {
  plan: PlanId;
  status: PlanStatus;
  renewsAt: string | null;
  entitlements: Entitlements;
  quota: { used: number; limit: number; remaining: number };
  links: { PRO: string | null; ELITE: string | null };
  annualLinks: { PRO: string | null; ELITE: string | null };
  dunning: { retryUrl: string | null; supportEmail: string } | null;
  plans: PlanOffer[];
  config: PricingConfig;
};

const PLAN_RANK: Record<PlanId, number> = { FREE: 0, PRO: 1, ELITE: 2 };

const STATUS_LABELS: Record<PlanStatus, string> = {
  NONE: "No plan",
  ACTIVE: "Active",
  PAST_DUE: "Payment due",
  CANCELLED: "Cancelled",
  EXPIRED: "Expired",
  REFUNDED: "Refunded",
  CHARGEBACK: "Disputed",
};

/** Identity framing, not feature framing: who you get to be on this tier. */
const TIER_FOR: Record<PlanId, string> = {
  FREE: "For finding out whether people buy through your videos.",
  PRO: "For creators who publish on a schedule and watch what converts.",
  ELITE: "For established creators working directly with brands.",
};

const FAQ: { q: string; a: string }[] = [
  {
    q: "Can I cancel whenever I want?",
    a: "Yes. No lock-in, no cancellation fee. Turn off auto-renew and your plan runs to the end of the period you already paid for.",
  },
  {
    q: "How does the monthly payment work?",
    a: "You approve a UPI AutoPay mandate once, and Razorpay charges the same amount each cycle. Your plan never lapses because you forgot to renew.",
  },
  {
    q: "What happens when I use my monthly uploads?",
    a: "Uploads pause until your allowance resets next month. Nothing is deleted and your existing videos keep working. You can upgrade any time to raise the limit immediately.",
  },
  {
    q: "Do I need to pay to sell through my videos?",
    a: "No. Product tags and store links work on every plan, including Free. Paying raises how much you can publish and unlocks the analytics that show which videos drive clicks.",
  },
  {
    q: "Is my payment information safe?",
    a: "Razorpay processes the payment and holds your card and UPI details. Card numbers never reach Getnayi's servers and are never stored in our database.",
  },
];

function formatDate(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  return d.toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" });
}

function Mark({ on }: { on: boolean }) {
  return (
    <span className={`st-cmpMark${on ? " st-cmpMark--on" : ""}`}>
      {on ? (
        <Check size={15} strokeWidth={2.5} aria-label="Included" />
      ) : (
        <Minus size={15} strokeWidth={2.5} aria-label="Not included" />
      )}
    </span>
  );
}

function initials(name: string): string {
  return name
    .split(" ")
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() ?? "")
    .join("");
}

export default function BillingClient({
  plan,
  status,
  renewsAt,
  entitlements,
  quota,
  links,
  annualLinks,
  dunning,
  plans,
  config,
}: BillingClientProps) {
  const isEntitled = status === "ACTIVE" && plan !== "FREE";
  const isPaidLapsed = plan !== "FREE" && !isEntitled;
  const exhausted = quota.remaining === 0;
  const usedPct =
    quota.limit > 0 ? Math.min(100, Math.round((quota.used / quota.limit) * 100)) : 0;

  const target = plans.find((p) => p.id === config.targetPlan);
  const free = plans.find((p) => p.id === "FREE");

  const multiple =
    free && target && free.videoLimit > 0
      ? Math.round(target.videoLimit / free.videoLimit)
      : null;

  const [activeTier, setActiveTier] = useState<PlanId>(config.targetPlan);
  const [cmpOpen, setCmpOpen] = useState(false);
  const [cycle, setCycle] = useState<BillingCycle>(config.defaultCycle);

  /** A cycle is only sellable when BOTH a price and a payment link exist. */
  function linkFor(cardId: PlanId, c: BillingCycle): string | null {
    if (cardId === "FREE") return null;
    if (c === "annual") return annualLinks[cardId as "PRO" | "ELITE"];
    return links[cardId as "PRO" | "ELITE"];
  }

  const annualSellable = plans.some(
    (p) => p.hasAnnual && Boolean(linkFor(p.id, "annual"))
  );
  // If nothing can actually be bought yearly, never present the option.
  const effectiveCycle: BillingCycle = annualSellable && cycle === "annual" ? "annual" : "monthly";

  const hero = exhausted
    ? {
        eyebrow: "Out of uploads",
        title: "You've used all your uploads this month.",
        sub: `Free resets next month. Creator Pro gives you ${target?.videoLimit ?? 20} a month so a busy week never stops you publishing.`,
      }
    : isPaidLapsed
      ? {
          eyebrow: "Payment incomplete",
          title: "Your Pro features are paused.",
          sub: "Nothing was deleted. Reactivate and your analytics, priority review and upload allowance come straight back.",
        }
      : { eyebrow: config.eyebrow, title: config.headline, sub: config.subhead };

  const targetCycleLink = target ? linkFor(target.id, effectiveCycle) : null;
  const targetMonthlyLink = target ? linkFor(target.id, "monthly") : null;
  const canBuyTarget =
    Boolean(targetCycleLink ?? targetMonthlyLink) && PLAN_RANK[config.targetPlan] > PLAN_RANK[plan];

  return (
    <div className="st-root">
      <header className="st-topbar">
        <div className="st-topbar-left">
          <Link href="/settings" aria-label="Back" className="st-backbtn">
            <ChevronLeft size={22} strokeWidth={2} />
          </Link>
          <h1 className="st-topbar-title">Plan &amp; billing</h1>
        </div>
      </header>

      <div className="st-shell st-price">
        {/* Dunning: a paused payment needs a way out, not just a label. */}
        {status === "PAST_DUE" && (
          <section className="st-dun st-rise" role="alert">
            <span className="st-dunIcon">
              <AlertTriangle size={18} strokeWidth={2.2} aria-hidden />
            </span>
            <div className="st-dunBody">
              <h2 className="st-dunTitle">Your last payment didn&apos;t go through</h2>
              <p className="st-dunText">
                Paid features are paused until it does. Your videos, analytics and uploads are all
                still there — nothing was deleted.
              </p>
              <div className="st-dunActions">
                {dunning?.retryUrl ? (
                  <a href={dunning.retryUrl} rel="noopener" className="st-btn st-btn--primary">
                    Retry payment
                  </a>
                ) : (
                  <a
                    href={`mailto:${dunning?.supportEmail ?? "support@getnayi.com"}?subject=Payment%20issue`}
                    className="st-btn st-btn--primary"
                  >
                    Contact support
                  </a>
                )}
                <a
                  href={`mailto:${dunning?.supportEmail ?? "support@getnayi.com"}?subject=Payment%20issue`}
                  className="st-btn st-btn--secondary"
                >
                  Get help
                </a>
              </div>
            </div>
          </section>
        )}

        {isEntitled ? (
          <section className="st-priceCurrent st-rise" aria-labelledby="current-plan">
            <div className="st-priceCurrentTop">
              <div>
                <h2 id="current-plan" className="st-priceCurrentName">
                  {plans.find((p) => p.id === plan)?.nameOverride ?? planDisplayName(plan)}
                </h2>
                <p className="st-priceCurrentMeta">
                  {renewsAt
                    ? `Renews ${formatDate(renewsAt)}`
                    : "Active, with no upcoming renewal date on file."}
                </p>
              </div>
              <span
                className={`st-planStatus${
                  status === "ACTIVE" ? " st-planStatus--ok" : " st-planStatus--bad"
                }`}
              >
                {STATUS_LABELS[status]}
              </span>
            </div>

            <div style={{ marginTop: 22 }}>
              <div className="st-priceBarTop">
                <span className="st-priceBarLabel">
                  Videos this month · {entitlements.maxResolution}
                </span>
                <span className="st-priceBarValue">
                  {quota.used} / {quota.limit}
                </span>
              </div>
              <div
                className="st-priceBar"
                role="progressbar"
                aria-valuenow={quota.used}
                aria-valuemin={0}
                aria-valuemax={quota.limit}
                aria-label="Monthly upload allowance used"
              >
                <div
                  className={`st-priceBarFill${exhausted ? " st-priceBarFill--full" : ""}`}
                  style={{ width: `${usedPct}%` }}
                />
              </div>
              <p className="st-priceBarHint">
                {exhausted
                  ? "You have used your full allowance. It resets at the start of next month."
                  : `${quota.remaining} ${quota.remaining === 1 ? "upload" : "uploads"} left this month.`}
              </p>
            </div>
          </section>
        ) : (
          <section className="st-priceHero st-rise">
            <span className="st-priceEyebrow">{hero.eyebrow}</span>
            <h2 className="st-priceH1">{hero.title}</h2>
            <p className="st-priceSub">{hero.sub}</p>
            <div className="st-priceHeroRule" />
          </section>
        )}

        {!isEntitled && annualSellable && (
          <div className="st-cycleWrap st-rise">
            <div className="st-cycle" role="tablist" aria-label="Billing period">
              <span className="st-cyclePill" data-annual={effectiveCycle === "annual"} aria-hidden />
              {(["monthly", "annual"] as BillingCycle[]).map((c) => (
                <button
                  key={c}
                  type="button"
                  role="tab"
                  aria-selected={effectiveCycle === c}
                  className={`st-cycleBtn${effectiveCycle === c ? " st-cycleBtn--on" : ""}`}
                  onClick={() => setCycle(c)}
                  onKeyDown={(e) => {
                    if (e.key === "ArrowRight" || e.key === "ArrowLeft") {
                      e.preventDefault();
                      setCycle(c === "monthly" ? "annual" : "monthly");
                    }
                  }}
                >
                  {c === "monthly" ? "Monthly" : "Yearly"}
                  {c === "annual" && target?.annualSavePercent ? (
                    <span className="st-cycleSave">−{target.annualSavePercent}%</span>
                  ) : null}
                </button>
              ))}
            </div>
            {effectiveCycle === "annual" && config.annualNote && (
              <p className="st-cycleNote">{config.annualNote}</p>
            )}
          </div>
        )}

        <div className="st-priceSwitch" role="tablist" aria-label="Choose a plan">
          {plans.map((p) => (
            <button
              key={p.id}
              type="button"
              role="tab"
              aria-selected={activeTier === p.id}
              className={`st-priceSwitchBtn${activeTier === p.id ? " st-priceSwitchBtn--on" : ""}`}
              onClick={() => setActiveTier(p.id)}
              onKeyDown={(e) => {
                if (e.key !== "ArrowRight" && e.key !== "ArrowLeft") return;
                e.preventDefault();
                const i = plans.findIndex((x) => x.id === p.id);
                const next =
                  e.key === "ArrowRight"
                    ? plans[(i + 1) % plans.length]
                    : plans[(i - 1 + plans.length) % plans.length];
                setActiveTier(next.id);
              }}
            >
              {p.nameOverride ?? p.name}
            </button>
          ))}
        </div>

        <div className="st-priceGrid">
          {plans.map((card, i) => {
            const isCurrent = card.id === plan;
            const isTarget = card.id === config.targetPlan;
            const monthlyHref = linkFor(card.id, "monthly");
            const annualHref = linkFor(card.id, "annual");
            const useAnnual = effectiveCycle === "annual" && Boolean(annualHref) && card.hasAnnual;
            const paymentHref = useAnnual ? annualHref : monthlyHref;
            const href = paymentHref ?? (card.id === "ELITE" ? "/contact" : null);
            const canAct = Boolean(href) && PLAN_RANK[card.id] > PLAN_RANK[plan];
            const features = [...card.features, ...(card.extraFeatures ?? [])];

            const showAnnual = useAnnual && card.annualPricePaise !== null;
            const amount = showAnnual ? rupees(card.annualPricePaise as number) : card.price;
            const was = showAnnual
              ? card.annualWasPricePaise
                ? rupees(card.annualWasPricePaise)
                : null
              : card.wasPrice;
            const per = showAnnual ? "per year" : card.cadence;
            const perMonthHint =
              showAnnual && card.annualPricePaise !== null
                ? `≈ ${rupees(annualPerMonth(card.annualPricePaise))}/month`
                : null;
            // Never render a "Save null%" — a yearly price that is not actually
            // cheaper than 12 monthly payments simply shows no saving claim.
            const saveLabel =
              showAnnual && card.annualSavePercent !== null
                ? `Save ${card.annualSavePercent}% vs paying monthly`
                : !showAnnual && card.savePercent !== null
                  ? `Save ${card.savePercent}% at the launch price`
                  : null;

            return (
              <article
                key={card.id}
                className={`st-priceTier${isTarget && !isCurrent ? " st-priceTier--target" : ""}${
                  activeTier === card.id ? "" : " st-priceTier--off"
                } st-rise st-rise--${i + 1}`}
              >
                {isTarget && !isCurrent && card.badge && (
                  <span className="st-priceTierBadge">{card.badge}</span>
                )}

                <div className="st-priceTierHead">
                  <h3 className="st-priceTierName">{card.nameOverride ?? card.name}</h3>
                </div>
                <p className="st-priceTierFor">{card.summary ?? TIER_FOR[card.id]}</p>

                <div className="st-priceAmount">
                  {was && <span className="st-priceWas">{was}</span>}
                  <span className="st-priceNum">{amount}</span>
                  <span className="st-pricePer">{per}</span>
                </div>
                {perMonthHint && <p className="st-pricePerMonth">{perMonthHint}</p>}

                {isTarget && !isCurrent && saveLabel && (
                  <span className="st-priceSave">
                    <TrendingUp size={12} strokeWidth={2.4} aria-hidden />
                    {saveLabel}
                  </span>
                )}

                <ul className="st-priceList">
                  {features.map((f) => (
                    <li key={f} className="st-priceItem">
                      <Check size={15} strokeWidth={2.5} aria-hidden />
                      <span>{f}</span>
                    </li>
                  ))}
                </ul>

                {canAct ? (
                  <div className="st-priceTierCta">
                    {paymentHref ? (
                      <a
                        href={paymentHref}
                        rel="noopener"
                        className={`st-btn ${isTarget ? "st-btn--primary" : "st-btn--secondary"}`}
                      >
                        {isTarget ? config.ctaLabel : "Request Elite"}
                      </a>
                    ) : (
                      <Link href={href as string} className="st-btn st-btn--secondary">
                        Request Elite
                      </Link>
                    )}
                    {isTarget && <p className="st-priceTierHint">{config.ctaReassurance}</p>}
                  </div>
                ) : (
                  <p className="st-priceTierNote">
                    {isCurrent
                      ? "Your current plan."
                      : card.id === "ELITE"
                        ? "By invitation — keep earning to qualify."
                        : "Included on every account."}
                  </p>
                )}
              </article>
            );
          })}
        </div>

        <div className="st-offerTrust" style={{ marginTop: 26, justifyContent: "flex-start" }}>
          <span className="st-offerTrustItem">
            <ShieldCheck size={14} strokeWidth={2} aria-hidden />
            Payments secured by Razorpay
          </span>
          <span className="st-offerTrustItem">
            <Smartphone size={14} strokeWidth={2} aria-hidden />
            UPI AutoPay, cards, netbanking
          </span>
          <span className="st-offerTrustItem">
            <CalendarX size={14} strokeWidth={2} aria-hidden />
            Cancel anytime
          </span>
        </div>

        {config.testimonials.length > 0 && (
          <section className="st-rise st-rise--2">
            <div className="st-quotes">
              {config.testimonials.slice(0, 3).map((t) => (
                <figure key={t.id} className="st-quote" style={{ margin: 0 }}>
                  <div className="st-quoteHead">
                    <span className="st-quoteAvatar">
                      {t.avatarUrl ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img src={t.avatarUrl} alt="" loading="lazy" />
                      ) : (
                        initials(t.name)
                      )}
                    </span>
                    <figcaption className="st-quoteWho">
                      <div className="st-quoteName">
                        {t.name}
                        {t.isSample && <span className="st-sampleTag">Sample</span>}
                      </div>
                      <div className="st-quoteHandle">{t.handle}</div>
                    </figcaption>
                  </div>
                  <blockquote className="st-quoteBody" style={{ margin: "13px 0 0" }}>
                    “{t.quote}”
                  </blockquote>
                  {t.result && (
                    <span className="st-quoteResult">
                      <TrendingUp size={13} strokeWidth={2.2} aria-hidden />
                      {t.result}
                    </span>
                  )}
                </figure>
              ))}
            </div>
          </section>
        )}

        <section className="st-cmp st-rise st-rise--3" data-open={cmpOpen}>
          <button
            type="button"
            className="st-cmpHead"
            aria-expanded={cmpOpen}
            onClick={() => setCmpOpen((v) => !v)}
          >
            Compare plans in detail
            <ChevronDown size={16} strokeWidth={2} className="st-cmpChev" aria-hidden />
          </button>
          <table className={`st-cmpTable${cmpOpen ? "" : " st-cmpTable--off"}`}>
            <thead>
              <tr>
                <th scope="col" style={{ textAlign: "left" }}>
                  Feature
                </th>
                {plans.map((c) => (
                  <th key={c.id} scope="col" className={c.id === plan ? "st-cmpCurrent" : ""}>
                    {c.nameOverride ?? c.name}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              <tr>
                <th scope="row">Videos per month</th>
                {plans.map((c) => (
                  <td key={c.id} className={c.id === plan ? "st-cmpCurrent" : ""}>
                    {c.videoLimit.toLocaleString("en-IN")}
                  </td>
                ))}
              </tr>
              <tr>
                <th scope="row">Max upload quality</th>
                {plans.map((c) => (
                  <td key={c.id} className={c.id === plan ? "st-cmpCurrent" : ""}>
                    {c.maxResolution}
                  </td>
                ))}
              </tr>
              <tr>
                <th scope="row">Priority review</th>
                {plans.map((c) => (
                  <td key={c.id} className={c.id === plan ? "st-cmpCurrent" : ""}>
                    <Mark on={c.priorityModeration} />
                  </td>
                ))}
              </tr>
              <tr>
                <th scope="row">Creator analytics</th>
                {plans.map((c) => (
                  <td key={c.id} className={c.id === plan ? "st-cmpCurrent" : ""}>
                    <Mark on={c.analytics} />
                  </td>
                ))}
              </tr>
              <tr>
                <th scope="row">Verified badge</th>
                {plans.map((c) => (
                  <td key={c.id} className={c.id === plan ? "st-cmpCurrent" : ""}>
                    <Mark on={c.verifiedBadge} />
                  </td>
                ))}
              </tr>
            </tbody>
          </table>
        </section>

        <section className="st-rise st-rise--3">
          <div className="st-faq">
            {FAQ.map((item) => (
              <details key={item.q} className="st-faqItem">
                <summary className="st-faqQ">{item.q}</summary>
                <p className="st-faqA">{item.a}</p>
              </details>
            ))}
          </div>
        </section>

        <p className="st-planFoot" style={{ paddingTop: 28 }}>
          Access unlocks as soon as your payment is confirmed, and stays active until the end of the
          period you paid for. Razorpay processes the payment; card details never reach our servers.
        </p>
      </div>

      {canBuyTarget && target && targetCycleLink && (
        <div className="st-priceSticky">
          <div className="st-priceStickyBody">
            <p className="st-priceStickyPrice">
              {effectiveCycle === "annual" && target.annualPricePaise !== null
                ? rupees(target.annualPricePaise)
                : target.price}
              <span className="st-pricePer">
                {effectiveCycle === "annual" ? "per year" : target.cadence}
              </span>
            </p>
            <p className="st-priceStickyMeta">{config.ctaReassurance}</p>
          </div>
          <a href={targetCycleLink} rel="noopener" className="st-btn st-btn--primary">
            {config.ctaLabel}
          </a>
        </div>
      )}
    </div>
  );
}