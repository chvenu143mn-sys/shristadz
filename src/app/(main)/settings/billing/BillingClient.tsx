"use client";

import { useState } from "react";
import Link from "next/link";
import {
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
import { planDisplayName, type PlanOffer } from "@/lib/plan-presentation";
import type { PricingConfig } from "@/lib/pricing-types";
import "@/features/settings/settings.css";

type BillingClientProps = {
  plan: PlanId;
  status: PlanStatus;
  renewsAt: string | null;
  entitlements: Entitlements;
  quota: { used: number; limit: number; remaining: number };
  links: { PRO: string | null; ELITE: string | null };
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
    a: "You approve a UPI AutoPay mandate once, and Razorpay charges the same amount every month. Your plan never lapses because you forgot to renew.",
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
  const targetLink = config.targetPlan === "PRO" ? links.PRO : links.ELITE;
  const canBuyTarget = Boolean(targetLink) && PLAN_RANK[config.targetPlan] > PLAN_RANK[plan];

  const multiple =
    free && target && free.videoLimit > 0
      ? Math.round(target.videoLimit / free.videoLimit)
      : null;

  const roi = config.roi;
  const monthlyEarnings =
    roi.earningsPerThousandClicks !== null && roi.clicksPerMonth !== null
      ? Math.round((roi.earningsPerThousandClicks * roi.clicksPerMonth) / 1000)
      : null;

  // Mobile shows one tier at a time; start on the one being sold.
  const [activeTier, setActiveTier] = useState<PlanId>(config.targetPlan);
  const [cmpOpen, setCmpOpen] = useState(false);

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
      : {
          eyebrow: config.eyebrow,
          title: config.headline,
          sub: config.subhead,
        };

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
        {isEntitled ? (
          /* An active subscriber gets a receipt, not a sales pitch. */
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

        {/* Mobile-only tier switcher: one decision on screen at a time. */}
        <div className="st-priceSwitch" role="tablist" aria-label="Choose a plan">
          {plans.map((p) => (
            <button
              key={p.id}
              type="button"
              role="tab"
              aria-selected={activeTier === p.id}
              className={`st-priceSwitchBtn${
                activeTier === p.id ? " st-priceSwitchBtn--on" : ""
              }`}
              onClick={() => setActiveTier(p.id)}
            >
              {p.nameOverride ?? p.name}
            </button>
          ))}
        </div>

        <div className="st-priceGrid">
          {plans.map((card, i) => {
            const isCurrent = card.id === plan;
            const isTarget = card.id === config.targetPlan;
            const paymentHref = card.id === "FREE" ? null : links[card.id as "PRO" | "ELITE"];
            const href = paymentHref ?? (card.id === "ELITE" ? "/contact" : null);
            const canAct = Boolean(href) && PLAN_RANK[card.id] > PLAN_RANK[plan];
            const features = [...card.features, ...(card.extraFeatures ?? [])];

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
                  <h3 className="st-priceTierName">
                    {card.nameOverride ?? card.name}
                  </h3>
                </div>
                <p className="st-priceTierFor">{card.summary ?? TIER_FOR[card.id]}</p>

                <div className="st-priceAmount">
                  {card.wasPrice && <span className="st-priceWas">{card.wasPrice}</span>}
                  <span className="st-priceNum">{card.price}</span>
                  <span className="st-pricePer">{card.cadence}</span>
                </div>

                {isTarget && !isCurrent && card.savePercent !== null && (
                  <span className="st-priceSave">
                    <TrendingUp size={12} strokeWidth={2.4} aria-hidden />
                    Save {card.savePercent}% at the launch price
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

        {/* Trust, stated once, where the decision happens. */}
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

        {monthlyEarnings !== null && (
          <section className="st-rise st-rise--2">
            <div className="st-roi">
              <div className="st-roiRow">
                <span className="st-roiLabel">Product-link clicks per creator, per month</span>
                <span className="st-roiValue">
                  {roi.clicksPerMonth?.toLocaleString("en-IN")}
                </span>
              </div>
              <div className="st-roiRow" style={{ borderBottom: 0 }}>
                <span className="st-roiLabel">
                  Earned per 1,000 clicks
                  {roi.isSample && <span className="st-sampleTag">Sample</span>}
                </span>
                <span className="st-roiValue">₹{roi.earningsPerThousandClicks}</span>
              </div>
              <div className="st-roiNet">
                <span className="st-roiNetLabel">Estimated monthly earnings</span>
                <span className="st-roiNetValue">
                  ₹{monthlyEarnings.toLocaleString("en-IN")}
                </span>
              </div>
              <p className="st-roiBasis">{roi.basis}</p>
            </div>
          </section>
        )}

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

        {/* Comparison collapsed by default — a table nobody reads is not transparency. */}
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
                  <th
                    key={c.id}
                    scope="col"
                    className={c.id === plan ? "st-cmpCurrent" : ""}
                  >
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

      {canBuyTarget && target && (
        <div className="st-priceSticky">
          <div className="st-priceStickyBody">
            <p className="st-priceStickyPrice">
              {target.price}
              <span className="st-pricePer">{target.cadence}</span>
            </p>
            <p className="st-priceStickyMeta">{config.ctaReassurance}</p>
          </div>
          <a href={targetLink as string} rel="noopener" className="st-btn st-btn--primary">
            {config.ctaLabel}
          </a>
        </div>
      )}
    </div>
  );
}
