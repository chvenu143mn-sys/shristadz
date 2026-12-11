"use client";

import { Check, ChevronLeft, Loader2, ShieldAlert } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { useBack } from "@/hooks/useBack";
import { UPLOAD_BLOCK_MESSAGES, parseAllowance, type UploadAllowance } from "@/lib/upload-policy";

import "@/features/settings/settings.css";

type CreatorStatus = {
  allowance: UploadAllowance | null;
  verdictCount: number | null;
  thresholds: {
    approvals: number;
    strikeWindowDays: number;
    strikesBeforeHold: number;
  };
  copy: {
    eligible: string;
    progress: string | null;
    decay: string;
  };
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isCount(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value) && value >= 0;
}

/**
 * Narrow the status payload field by field. A shape mismatch is an error
 * state, never a half-rendered page: every value below is shown to the
 * creator as fact.
 */
function parseStatus(value: unknown): CreatorStatus | null {
  if (!isRecord(value)) return null;

  let allowance: UploadAllowance | null;
  if (value.allowance === null) {
    allowance = null;
  } else {
    const parsed = parseAllowance(value.allowance);
    if (!parsed) return null;
    allowance = parsed;
  }

  const verdictCount = value.verdictCount;
  if (verdictCount !== null && !isCount(verdictCount)) return null;

  const thresholds = value.thresholds;
  if (!isRecord(thresholds)) return null;
  const approvals = thresholds.approvals;
  const strikeWindowDays = thresholds.strikeWindowDays;
  const strikesBeforeHold = thresholds.strikesBeforeHold;
  if (!isCount(approvals) || !isCount(strikeWindowDays) || !isCount(strikesBeforeHold)) {
    return null;
  }

  const copy = value.copy;
  if (!isRecord(copy)) return null;
  if (typeof copy.eligible !== "string" || typeof copy.decay !== "string") return null;
  if (copy.progress !== null && typeof copy.progress !== "string") return null;

  return {
    allowance,
    verdictCount,
    thresholds: { approvals, strikeWindowDays, strikesBeforeHold },
    copy: { eligible: copy.eligible, progress: copy.progress, decay: copy.decay },
  };
}

function formatDate(value: string): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  return date.toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" });
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="st-section" style={{ marginTop: 20 }}>
      <p className="st-section-head">{title}</p>
      <div className="st-card st-card-pad" style={{ marginTop: 6 }}>
        {children}
      </div>
    </section>
  );
}

export function CreatorTrustClient() {
  const goBack = useBack();
  const [state, setState] = useState<"loading" | "error" | "ready">("loading");
  const [status, setStatus] = useState<CreatorStatus | null>(null);

  const load = useCallback(async (signal?: AbortSignal) => {
    setState("loading");
    try {
      const res = await fetch("/api/me/creator-status", { cache: "no-store", signal });
      if (signal?.aborted) return;
      if (!res.ok) throw new Error(`status ${res.status}`);
      const parsed = parseStatus(await res.json());
      if (signal?.aborted) return;
      if (!parsed) throw new Error("unexpected payload");
      setStatus(parsed);
      setState("ready");
    } catch {
      if (signal?.aborted) return;
      setState("error");
    }
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    void load(controller.signal);
    return () => controller.abort();
  }, [load]);

  const allowance = status?.allowance ?? null;
  const thresholds = status?.thresholds;
  const copy = status?.copy;
  const hasHistory = (status?.verdictCount ?? 0) > 0 || (allowance?.liveStrikes ?? 0) > 0;
  const approvals = allowance?.approvalsSinceStrike ?? 0;
  const maxApprovals = thresholds?.approvals ?? 10;
  const progressPct =
    maxApprovals > 0 ? Math.min(100, Math.round((approvals / maxApprovals) * 100)) : 0;

  return (
    <div className="st-root">
      <header className="st-topbar">
        <div className="st-topbar-left">
          <button type="button" aria-label="Back" onClick={() => goBack()} className="st-backbtn">
            <ChevronLeft size={22} strokeWidth={2} />
          </button>
          <h1 className="st-topbar-title">Creator status</h1>
        </div>
      </header>

      {state === "loading" ? (
        <div className="st-empty" style={{ paddingTop: 80 }}>
          <Loader2 size={40} strokeWidth={1.5} aria-hidden="true" className="text-ink-3" />
          <h2 className="st-emptyTitle" style={{ marginTop: 24 }}>
            Loading your creator status
          </h2>
          <p className="st-emptySub">This only takes a moment.</p>
        </div>
      ) : state === "error" ? (
        <div className="st-empty" style={{ paddingTop: 80 }}>
          <ShieldAlert size={40} strokeWidth={1.5} aria-hidden="true" className="text-ink-3" />
          <h2 className="st-emptyTitle" style={{ marginTop: 24 }}>
            Couldn&rsquo;t load your creator status
          </h2>
          <p className="st-emptySub">Check your connection and try again.</p>
          <button
            type="button"
            className="st-btn st-btn--secondary"
            style={{ marginTop: 24 }}
            onClick={() => void load()}
          >
            Try again
          </button>
        </div>
      ) : status && thresholds && copy ? (
        <div className="st-page st-page-pad" style={{ paddingBottom: 40 }}>
          <Section title="Auto-publish">
            {allowance === null ? (
              <p className="st-help">Status is unavailable right now. Try again shortly.</p>
            ) : (
              <>
                <p style={{ margin: 0, fontSize: 15, fontWeight: 600, color: "var(--st-ink)" }}>
                  {allowance.autoPublishEligible ? "Eligible for auto-publish" : "Not eligible yet"}
                </p>
                <p style={{ margin: "6px 0 0", fontSize: 14, color: "var(--st-ink-2)" }}>
                  {approvals} of {maxApprovals} approvals
                </p>
                <div
                  role="progressbar"
                  aria-label="Approvals toward auto-publish"
                  aria-valuemin={0}
                  aria-valuemax={maxApprovals}
                  aria-valuenow={approvals}
                  style={{
                    marginTop: 12,
                    height: 4,
                    borderRadius: "var(--radius-full)",
                    background: "var(--st-line)",
                    overflow: "hidden",
                  }}
                >
                  <div
                    style={{
                      height: "100%",
                      width: `${progressPct}%`,
                      background: "var(--st-ink)",
                      transition: "width 150ms ease",
                    }}
                  />
                </div>
                <ul
                  aria-label="Approval checklist"
                  style={{
                    display: "flex",
                    flexWrap: "wrap",
                    gap: 6,
                    listStyle: "none",
                    margin: "14px 0 0",
                    padding: 0,
                  }}
                >
                  {Array.from({ length: maxApprovals }, (_, index) => {
                    const complete = index < approvals;
                    return (
                      <li
                        key={index}
                        aria-label={`Approval ${index + 1}`}
                        aria-current={complete ? "step" : undefined}
                        style={{
                          display: "inline-flex",
                          alignItems: "center",
                          gap: 4,
                          minHeight: 28,
                          padding: "0 8px",
                          border: "1px solid var(--st-line)",
                          borderRadius: "var(--st-radius-pill)",
                          background: complete ? "var(--st-surface-2)" : "transparent",
                          color: complete ? "var(--st-ink)" : "var(--st-ink-3)",
                          fontSize: 11,
                          whiteSpace: "nowrap",
                        }}
                      >
                        {complete ? <Check size={12} aria-hidden="true" /> : null}
                        Approval {index + 1}
                      </li>
                    );
                  })}
                </ul>
                <p className="st-help" style={{ margin: "12px 0 0" }}>
                  {allowance.autoPublishEligible
                    ? "Your approval progress meets the eligibility threshold."
                    : hasHistory
                      ? `${Math.max(0, maxApprovals - approvals)} more approvals needed`
                      : "Your checklist updates as your videos are reviewed."}
                </p>
                <p className="st-help" style={{ margin: "8px 0 0" }}>
                  Auto-publishing runs only while the site-wide switch is on.
                </p>
              </>
            )}
          </Section>

          <Section title="Upload allowance">
            {allowance === null ? (
              <p className="st-help">Allowance is unavailable right now. Try again shortly.</p>
            ) : (
              <>
                <div
                  style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(190px, 1fr))", gap: 10 }}
                >
                  <div className="st-card st-card--surface2 st-card-pad">
                    <p className="st-row-title">Daily uploads</p>
                    <p style={{ margin: "8px 0 0", fontSize: 16, fontWeight: 600, color: "var(--st-ink)" }}>
                      {allowance.daily.used} of {allowance.daily.limit} used
                    </p>
                    <p className="st-help" style={{ margin: "4px 0 0" }}>
                      {allowance.daily.remaining} remaining today
                    </p>
                  </div>
                  <div className="st-card st-card--surface2 st-card-pad">
                    <p className="st-row-title">Monthly uploads</p>
                    <p style={{ margin: "8px 0 0", fontSize: 16, fontWeight: 600, color: "var(--st-ink)" }}>
                      {allowance.monthly.used} of {allowance.monthly.limit} used
                    </p>
                    <p className="st-help" style={{ margin: "4px 0 0" }}>
                      {allowance.monthly.remaining} remaining this month
                    </p>
                  </div>
                </div>
                {allowance.reason ? (
                  <p className="st-error" role="alert" style={{ marginTop: 10 }}>
                    {UPLOAD_BLOCK_MESSAGES[allowance.reason](allowance)}
                  </p>
                ) : null}
              </>
            )}
          </Section>

          <Section title="Strikes">
            <p style={{ margin: 0, fontSize: 14, color: "var(--st-ink)" }}>
              {allowance?.liveStrikes ?? 0} live{" "}
              {(allowance?.liveStrikes ?? 0) === 1 ? "strike" : "strikes"} in the last{" "}
              {thresholds.strikeWindowDays} days
            </p>
            <p className="st-help" style={{ marginTop: 6 }}>
              {thresholds.strikesBeforeHold} live strikes start a hold on uploads.
            </p>

            {allowance?.hold ? (
              <div
                className="st-card st-card--surface2 st-card-pad"
                style={{ marginTop: 12 }}
              >
                <p className="st-row-title">
                  {allowance.hold.source === "ADMIN" ? "Hold set by Getnayi" : "Automatic hold"}
                </p>
                <p className="st-row-sub st-row-sub--wrap" style={{ marginTop: 4 }}>
                  Uploads are paused until {formatDate(allowance.hold.endsAt)}. The hold lifts by
                  itself.
                </p>
                <p className="st-help" style={{ marginTop: 6 }}>
                  {allowance.hold.reason}
                </p>
              </div>
            ) : null}
          </Section>

          <Section title="Creator status FAQ">
            <div className="st-faq" style={{ marginTop: 0 }}>
              <details className="st-faqItem">
                <summary className="st-faqQ">How do strikes affect my approval progress?</summary>
                <p className="st-faqA">
                  {copy.decay} A hold pauses uploads until the date shown above. The live-strike
                  window and hold threshold are shown in your status.
                </p>
              </details>
              <details className="st-faqItem">
                <summary className="st-faqQ">Does eligibility mean my videos publish automatically?</summary>
                <p className="st-faqA">
                  Eligibility is based on your approval progress. Auto-publishing also requires the
                  site-wide switch to be on.
                </p>
              </details>
              <details className="st-faqItem">
                <summary className="st-faqQ">Why are there daily and monthly upload limits?</summary>
                <p className="st-faqA">
                  These are separate allowances. The daily limit applies independently of your
                  plan’s monthly upload allowance.
                </p>
              </details>
            </div>
          </Section>
        </div>
      ) : null}
    </div>
  );
}
