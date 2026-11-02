import Link from "next/link";
import { ArrowRight, Circle, CircleCheck, Clock, Lock } from "lucide-react";
import type { BrandPathRow, CreatorPathRow } from "@/lib/account-paths";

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

const STATE_COPY: Record<string, string> = {
  NOT_STARTED: "Not started",
  PENDING: "Pending review",
  NEEDS_CHANGES: "Needs changes",
  APPROVED_HOLDING: "Approved  -  finish your profile",
  LEGACY_HOLDING: "Active  -  finish your profile",
  ACTIVE: "Active",
  SUSPENDED: "Suspended",
};

export function ApplicationChecklist({
  creator,
  brand,
  intent,
}: {
  creator: CreatorPathRow;
  brand: BrandPathRow;
  intent: "creator" | null;
}) {
  // "Applied" is any real movement on either path  -  a plain account that has
  // never touched an application is the only state still on step one.
  const applied = creator.state !== "NOT_STARTED" || brand.state !== "NOT_STARTED";

  const steps: { title: string; detail: string; state: StepState; icon: typeof Clock }[] = [
    {
      title: "Submit your application",
      detail: applied
        ? `Creator: ${STATE_COPY[creator.state] ?? creator.state} · Brand: ${
            STATE_COPY[brand.state] ?? brand.state
          }`
        : "Tell us whether you are applying as a creator or a brand.",
      state: applied ? "done" : "current",
      icon: applied ? CircleCheck : Circle,
    },
    {
      title: "Wait for admin approval",
      detail: applied
        ? "An admin reviews every application. You will be notified either way."
        : "Locked until you submit an application.",
      state: applied ? "current" : "locked",
      icon: applied ? Clock : Lock,
    },
    {
      title: "Choose your plan",
      detail: "Plan details and checkout unlock the moment you are approved.",
      state: "locked",
      icon: Lock,
    },
  ];

  return (
    <section className="st-appCheck" aria-labelledby="st-appCheck-title">
      <h2 id="st-appCheck-title" className="st-appCheckTitle">
        Getting started
      </h2>

      <ol className="st-appSteps">
        {steps.map((step) => {
          const Icon = step.icon;
          return (
            <li key={step.title} className="st-appStep" data-state={step.state}>
              <span className="st-appStepIcon" aria-hidden>
                <Icon size={16} strokeWidth={2} />
              </span>
              <span className="st-appStepBody">
                <span className="st-appStepTitle">{step.title}</span>
                <span className="st-appStepDetail">{step.detail}</span>
              </span>
              <span className="st-appStepTag">
                {step.state === "done" ? "Done" : step.state === "current" ? "Now" : "Later"}
              </span>
            </li>
          );
        })}
      </ol>

      {/* On the ?intent=creator funnel the real form is directly below, so a
          second pair of buttons here would just compete with it. */}
      {intent !== "creator" && (
        <div className="st-appCheckActions">
          <Link
            className="st-appCheckBtn st-appCheckBtn--primary"
            href="/settings/billing?intent=creator"
          >
            Apply as a creator <ArrowRight size={16} aria-hidden />
          </Link>
          <Link className="st-appCheckBtn" href="/brand/application">
            Apply as a brand <ArrowRight size={16} aria-hidden />
          </Link>
        </div>
      )}
    </section>
  );
}
