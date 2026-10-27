"use client";

import { useState } from "react";
import { Check } from "lucide-react";
import { useToast } from "@/lib/ui/Toast";
import type { Entitlements, Subscription } from "@/lib/entitlements/types";
import { STATUS_LABELS, planDisplayName, type PlanOffer } from "@/lib/plan-presentation";

interface CurrentPlanHeroProps {
  subscription: Subscription;
  entitlements: Entitlements;
  quota: { used: number; limit: number; remaining: number };
  /**
   * The offer for the plan on this subscription, so the price on screen is the
   * same price checkout charges. This was hardcoded to ₹399/₹799, which drifts
   * from the server catalog the moment an admin overrides a display price  -  the
   * customer would be quoted one number and charged another. Null falls back to
   * the historical literals so a missing offer never blanks the line.
   */
  planOffer?: PlanOffer | null;
}

export function CurrentPlanHero({
  subscription,
  entitlements,
  quota,
  planOffer,
}: CurrentPlanHeroProps) {
  const { plan, status, renewsAt } = subscription;
  const isEntitled = status === "ACTIVE" && plan !== "FREE";
  const exhausted = quota.remaining === 0;
  const usedPct = quota.limit > 0 ? Math.min(100, Math.round((quota.used / quota.limit) * 100)) : 0;

  const [cancelState, setCancelState] = useState<"idle" | "confirming" | "processing" | "done">("idle");
  const [cancelProcessing, setCancelProcessing] = useState(false);
  const [cancelError, setCancelError] = useState<string | null>(null);
  const { toast } = useToast();

  async function handleCancel() {
    setCancelProcessing(true);
    setCancelError(null);
    try {
      const res = await fetch("/api/billing/cancel", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ cancelAtPeriodEnd: true }),
      });
      const body = await res.json();
      if (!res.ok) {
        setCancelError(body?.error?.message ?? "Could not cancel subscription");
        setCancelProcessing(false);
        return;
      }
      setCancelState("done");
      setCancelProcessing(false);
      toast("Subscription will be cancelled at the end of the billing period.");
    } catch {
      setCancelError("Network error. Please try again.");
      setCancelProcessing(false);
    }
  }

  function formatDate(iso: string): string {
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return "";
    return d.toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" });
  }

  // Prefer the live offer; the literals remain only as a guard against a
  // missing offer blanking the price line for a paying customer.
  const priceDisplay =
    plan === "FREE" || plan === "ELITE"
      ? "Free"
      : planOffer
        ? `${planOffer.price}/${planOffer.cadence}`
        : plan === "PRO"
          ? "₹399/month"
          : "₹799/month";

  return (
    <section className="st-priceCurrent">
      <div className="st-priceCurrentTop">
        <div>
          <h2 className="st-priceCurrentName">
            {planDisplayName(plan)}
          </h2>
          <p className="st-priceCurrentMeta">
            <span style={{ fontWeight: 700, color: "var(--st-ink)" }}>{priceDisplay}</span>{" "}
            •{" "}
            <span className={`st-planStatus ${status === "ACTIVE" ? "st-planStatus--ok" : "st-planStatus--bad"}`}>
              {STATUS_LABELS[status]}
            </span>
            {renewsAt && status === "ACTIVE" ? ` · Renews ${formatDate(renewsAt)}` : null}
          </p>
        </div>

        {isEntitled && cancelState === "idle" && (
          <button
            type="button"
            onClick={() => setCancelState("confirming")}
            className="st-btn st-btn--secondary st-btn--sm"
          >
            Cancel subscription
          </button>
        )}
      </div>

      {/* Quota meter */}
      <div className="st-planQuota">
        <div className="st-planQuotaTop">
          <span className="st-planQuotaLabel">Videos this month · {entitlements.maxResolution}</span>
          <span className="st-planQuotaValue">
            {quota.used} / {quota.limit}
          </span>
        </div>
        <div
          className="st-planQuotaTrack"
          role="progressbar"
          aria-valuenow={quota.used}
          aria-valuemin={0}
          aria-valuemax={quota.limit}
          aria-label="Monthly upload allowance used"
        >
          <div
            className={`st-planQuotaFill${exhausted ? " st-planQuotaFill--full" : ""}`}
            style={{ transform: `scaleX(${usedPct / 100})`, width: "100%" }}
          />
        </div>
        <p className="st-planQuotaHint">
          {exhausted
            ? "You have used your full allowance. It resets at the start of next month."
            : `${quota.remaining} ${quota.remaining === 1 ? "upload" : "uploads"} left this month.`}
        </p>
      </div>

      {/* Cancel flow */}
      {cancelState === "confirming" && (
        <div className="st-cancelConfirm">
          <p className="st-cancelText">
            Your subscription will remain active until the end of the billing period. You will not be charged again.
          </p>
          <div className="st-cancelActions">
            <button
              type="button"
              onClick={handleCancel}
              disabled={cancelProcessing}
              className="st-btn st-btn--destructive"
            >
              {cancelProcessing ? "Cancelling…" : "Confirm cancellation"}
            </button>
            <button
              type="button"
              onClick={() => setCancelState("idle")}
              className="st-btn st-btn--secondary"
            >
              Keep subscription
            </button>
          </div>
          {cancelError && (
            <p className="st-error" role="alert">
              {cancelError}
            </p>
          )}
        </div>
      )}

      {cancelState === "done" && (
        <div className="st-cancelDone">
          <Check size={16} strokeWidth={2.5} aria-hidden />
          <span>Subscription will be cancelled at the end of the billing period.</span>
        </div>
      )}
    </section>
  );
}
