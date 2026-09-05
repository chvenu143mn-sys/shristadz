"use client";

import { Check, CheckCircle2, ChevronLeft } from "lucide-react";
import { useRouter, useSearchParams } from "next/navigation";
import { useState } from "react";
import "@/features/settings/settings.css";

type ReportType = "video" | "comment" | "user" | "brand" | "other";
type Reason = "spam" | "harassment" | "hate-speech" | "violence" | "misinformation" | "ip" | "other";

const reportTypes: { id: ReportType; label: string }[] = [
  { id: "video", label: "Video" },
  { id: "comment", label: "Comment" },
  { id: "user", label: "User" },
  { id: "brand", label: "Brand" },
  { id: "other", label: "Other" },
];

const reasons: { id: Reason; label: string }[] = [
  { id: "spam", label: "Spam" },
  { id: "harassment", label: "Harassment or bullying" },
  { id: "hate-speech", label: "Hate speech" },
  { id: "violence", label: "Violence or dangerous content" },
  { id: "misinformation", label: "Misinformation" },
  { id: "ip", label: "Intellectual property violation" },
  { id: "other", label: "Other" },
];

function RadioRow({
  label,
  active,
  onSelect,
}: {
  label: string;
  active: boolean;
  onSelect: () => void;
}) {
  return (
    <button type="button" role="radio" aria-checked={active} onClick={onSelect} className="st-radioRow">
      <span className="st-radioLabel" style={{ flex: 1 }}>
        {label}
      </span>
      <span className={`st-radioCircle ${active ? "st-radioCircle--on" : ""}`}>
        {active && <Check size={16} strokeWidth={2} className="st-radioCheck" />}
      </span>
    </button>
  );
}

export default function ReportPage() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [type, setType] = useState<ReportType | null>(null);
  const [reason, setReason] = useState<Reason | null>(null);
  const [details, setDetails] = useState("");
  const [submitted, setSubmitted] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);

  const canSubmit = type !== null && reason !== null && !submitting;

  const handleSubmit = async () => {
    if (!canSubmit || !type || !reason) return;
    setSubmitting(true);
    setSubmitError(null);
    try {
      const videoId = searchParams.get("videoId");
      const productId = searchParams.get("productId");
      const description = details.trim() ? `[${type}] ${details.trim()}` : `[${type}]`;
      const res = await fetch("/api/reports", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...(videoId ? { videoId } : productId ? { productId } : {}),
          reason,
          description,
        }),
      });
      if (!res.ok) {
        const j = await res.json().catch(() => null);
        throw new Error(j?.error ?? "Couldn't submit report");
      }
      setSubmitted(true);
    } catch (e) {
      setSubmitError(e instanceof Error ? e.message : "Couldn't submit report");
    } finally {
      setSubmitting(false);
    }
  };

  if (submitted) {
    return (
      <div className="st-root" style={{ display: "flex", flexDirection: "column" }}>
        <header className="st-topbar">
          <div className="st-topbar-left">
            <button type="button" aria-label="Back" onClick={() => router.back()} className="st-backbtn">
              <ChevronLeft size={20} strokeWidth={2} />
            </button>
            <h1 className="st-topbar-title">Report</h1>
          </div>
        </header>

        <div className="st-empty" style={{ flex: 1 }}>
          <span className="st-emptyIcon">
            <CheckCircle2 size={28} strokeWidth={1.75} />
          </span>
          <h2 className="st-emptyTitle" style={{ fontSize: 20, letterSpacing: "-0.02em" }}>
            Report submitted
          </h2>
          <p className="st-emptySub">Thanks for letting us know. We&rsquo;ll review within 24 hours.</p>
          <button type="button" className="st-btn st-btn--secondary" style={{ marginTop: 24 }} onClick={() => router.back()}>
            Done
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="st-root">
      <header className="st-topbar">
        <div className="st-topbar-left">
          <button type="button" aria-label="Back" onClick={() => router.back()} className="st-backbtn">
            <ChevronLeft size={20} strokeWidth={2} />
          </button>
          <h1 className="st-topbar-title">Report</h1>
        </div>
      </header>

      <div className="st-shell" style={{ padding: 0 }}>
        <section className="st-section" style={{ marginTop: 24 }}>
          <h2 className="st-section-head">What are you reporting?</h2>
          <div className="st-list" role="radiogroup" aria-label="Report type">
            {reportTypes.map((t) => (
              <RadioRow key={t.id} label={t.label} active={type === t.id} onSelect={() => { setType(t.id); setReason(null); }} />
            ))}
          </div>
        </section>

        {type !== null && (
          <section className="st-section">
            <h2 className="st-section-head">Why are you reporting this?</h2>
            <div className="st-list" role="radiogroup" aria-label="Report reason">
              {reasons.map((r) => (
                <RadioRow key={r.id} label={r.label} active={reason === r.id} onSelect={() => setReason(r.id)} />
              ))}
            </div>
          </section>
        )}

        {type !== null && reason !== null && (
          <section className="st-section">
            <h2 className="st-section-head">
              Tell us more <span style={{ color: "var(--st-ink-3)" }}>(optional)</span>
            </h2>
            <div className="st-reportTextWrap">
              <textarea
                value={details}
                onChange={(e) => setDetails(e.target.value)}
                placeholder="Add any details that will help our review team"
                rows={4}
                maxLength={500}
                className="st-textarea"
                style={{ border: 0, background: "transparent", padding: 0, borderRadius: 0, minHeight: 88 }}
              />
              <p className="st-counter">{details.length}/500</p>
            </div>
          </section>
        )}

        <div style={{ marginTop: 24, padding: "0 16px" }}>
          <button
            type="button"
            className="st-btn st-btn--primary st-btn--full"
            disabled={!canSubmit}
            onClick={handleSubmit}
            style={{ opacity: !canSubmit ? 0.45 : 1 }}
          >
            {submitting ? "Submitting…" : "Submit report"}
          </button>
          {submitError && (
            <p className="st-error" role="alert" style={{ textAlign: "center", marginTop: 12 }}>
              {submitError}
            </p>
          )}
          <p className="st-help" style={{ textAlign: "center", marginTop: 12 }}>
            Reports are reviewed by our moderation team. False reports may affect your account.
          </p>
        </div>
      </div>
    </div>
  );
}
