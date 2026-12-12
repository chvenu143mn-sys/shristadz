"use client";

import Link from "next/link";
import { ArrowRight, Circle, CircleCheck, Clock, Lock } from "lucide-react";
import type { BrandPathRow, CreatorPathRow } from "@/lib/account-paths";
import { useContent } from "@/lib/use-content";

/**
 * Shown FIRST to a visitor who is not yet an approved creator or brand.
 *
 * The order is the point: check what has actually happened to your
 * application, then present the application itself, and only after approval
 * does the plan become something you can pay for. Until then step three stays
 * locked, so nobody fills in a form expecting to buy a plan they cannot
 * activate yet.
 */

type StepState = "done" | "current" | "locked";

const STATE_COPY_DEFAULT: Record<string, string> = {
  NOT_STARTED: "Not started",
  PENDING: "Pending review",
  NEEDS_CHANGES: "Needs changes",
  APPROVED_HOLDING: "Approved - finish your profile",
  LEGACY_HOLDING: "Active - finish your profile",
  ACTIVE: "Active",
  SUSPENDED: "Suspended",
};

export function ApplicationChecklist({
  creator,
  brand,
  intent,
  brandHidden,
}: {
  creator: CreatorPathRow;
  brand: BrandPathRow;
  intent: "creator" | null;
  /** Brand surfaces globally disabled — hide the brand CTA. */
  brandHidden?: boolean;
}) {
  const { entries: t } = useContent({
    "billing.app_title": "Getting started",
    "billing.app_step1_title": "Submit your application",
    "billing.app_step1_detail_idle": "Tell us whether you are applying as a creator or a brand.",
    "billing.app_step1_detail_applied": "Creator: {creator} · Brand: {brand}",
    "billing.app_step2_title": "Wait for admin approval",
    "billing.app_step2_detail_applied": "An admin reviews every application. You will be notified either way.",
    "billing.app_step2_detail_locked": "Locked until you submit an application.",
    "billing.app_step3_title": "Choose your plan",
    "billing.app_step3_detail": "Plan details and checkout unlock the moment you are approved.",
    "billing.app_tag_done": "Done",
    "billing.app_tag_now": "Now",
    "billing.app_tag_later": "Later",
    "billing.app_cta_creator": "Apply as a creator",
    "billing.app_cta_brand": "Apply as a brand",
    "billing.step_state_not_started": "Not started",
    "billing.step_state_pending": "Pending review",
    "billing.step_state_needs_changes": "Needs changes",
    "billing.step_state_approved_holding": "Approved - finish your profile",
    "billing.step_state_legacy_holding": "Active - finish your profile",
    "billing.step_state_active": "Active",
    "billing.step_state_suspended": "Suspended",
  });

  const stateLabel = (state: string): string => {
    const key = `billing.step_state_${state.toLowerCase()}`;
    return t[key] ?? STATE_COPY_DEFAULT[state] ?? state;
  };

  // "Applied" is any real movement on either path  -  a plain account that has
  // never touched an application is the only state still on step one.
  const applied = creator.state !== "NOT_STARTED" || brand.state !== "NOT_STARTED";

  const steps: { title: string; detail: string; state: StepState; icon: typeof Clock }[] = [
    {
      title: t["billing.app_step1_title"],
      detail: applied
        ? t["billing.app_step1_detail_applied"]
            .replace("{creator}", stateLabel(creator.state))
            .replace("{brand}", stateLabel(brand.state))
        : t["billing.app_step1_detail_idle"],
      state: applied ? "done" : "current",
      icon: applied ? CircleCheck : Circle,
    },
    {
      title: t["billing.app_step2_title"],
      detail: applied
        ? t["billing.app_step2_detail_applied"]
        : t["billing.app_step2_detail_locked"],
      state: applied ? "current" : "locked",
      icon: applied ? Clock : Lock,
    },
    {
      title: t["billing.app_step3_title"],
      detail: t["billing.app_step3_detail"],
      state: "locked",
      icon: Lock,
    },
  ];

  return (
    <section className="bl-appCheck" aria-labelledby="bl-appCheck-title">
      <h2 id="bl-appCheck-title" className="bl-appCheckTitle">
        {t["billing.app_title"]}
      </h2>

      <ol className="bl-appSteps">
        {steps.map((step) => {
          const Icon = step.icon;
          return (
            <li key={step.title} className="bl-appStep" data-state={step.state}>
              <span className="bl-appStepIcon" aria-hidden>
                <Icon size={16} strokeWidth={2} />
              </span>
              <span className="bl-appStepBody">
                <span className="bl-appStepTitle">{step.title}</span>
                <span className="bl-appStepDetail">{step.detail}</span>
              </span>
              <span className="bl-appStepTag">
                {step.state === "done"
                  ? t["billing.app_tag_done"]
                  : step.state === "current"
                    ? t["billing.app_tag_now"]
                    : t["billing.app_tag_later"]}
              </span>
            </li>
          );
        })}
      </ol>

      {/* On the ?intent=creator funnel the real form is directly below, so a
          second pair of buttons here would just compete with it. */}
      {intent !== "creator" && (
        <div className="bl-appCheckActions">
          <Link
            className="bl-appCheckBtn bl-appCheckBtn--primary"
            href="/settings/billing?intent=creator"
          >
            {t["billing.app_cta_creator"]} <ArrowRight size={16} aria-hidden />
          </Link>
          {!brandHidden && (
            <Link className="bl-appCheckBtn" href="/brand/application">
              {t["billing.app_cta_brand"]} <ArrowRight size={16} aria-hidden />
            </Link>
          )}
        </div>
      )}
    </section>
  );
}
