"use client";

import { ChevronLeft, Check, CheckCircle2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button } from "@/components/ui/Button";
import { cn } from "@/utils/cn";

type ReportType = "video" | "comment" | "user" | "brand" | "other";
type Reason =
  | "spam"
  | "harassment"
  | "hate-speech"
  | "violence"
  | "misinformation"
  | "ip"
  | "other";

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
    <button
      type="button"
      role="radio"
      aria-checked={active}
      onClick={onSelect}
      className="flex w-full items-center gap-4 px-4 py-3.5 text-left transition-colors duration-state ease-calm hover:bg-white/5 active:bg-white/8"
    >
      <span className="flex-1 text-body text-ink">{label}</span>
      <span
        className={cn(
          "flex h-[22px] w-[22px] shrink-0 items-center justify-center rounded-full border transition-colors duration-state ease-calm",
          active ? "border-accent bg-accent" : "border-line-strong bg-transparent"
        )}
      >
        {active && <Check size={13} strokeWidth={3} className="text-white" />}
      </span>
    </button>
  );
}

export default function ReportPage() {
  const router = useRouter();
  const [type, setType] = useState<ReportType | null>(null);
  const [reason, setReason] = useState<Reason | null>(null);
  const [details, setDetails] = useState("");
  const [submitted, setSubmitted] = useState(false);

  const canSubmit = type !== null && reason !== null;

  const handleSubmit = () => {
    if (!canSubmit) return;
    setSubmitted(true);
  };

  if (submitted) {
    return (
      <main className="flex min-h-[100dvh] flex-col pb-[calc(76px+env(safe-area-inset-bottom))]">
        <header
          className="sticky top-0 z-30 border-b border-line bg-bg/85 backdrop-blur-xl"
          style={{ paddingTop: "env(safe-area-inset-top)" }}
        >
          <div className="flex items-center gap-1 px-2 pb-3 pt-3">
            <button
              type="button"
              aria-label="Back"
              onClick={() => router.back()}
              className="flex h-10 w-10 items-center justify-center rounded-full text-ink transition-colors duration-state ease-calm hover:bg-white/8 active:bg-white/12"
            >
              <ChevronLeft size={22} strokeWidth={2} />
            </button>
            <h1 className="text-title font-bold tracking-tight">Report</h1>
          </div>
        </header>

        <div className="flex flex-1 flex-col items-center justify-center px-6 pb-16 text-center">
          <span className="flex h-16 w-16 items-center justify-center rounded-full bg-accent-soft">
            <CheckCircle2 size={32} strokeWidth={2} className="text-accent" />
          </span>
          <h2 className="mt-5 text-title font-bold tracking-tight text-ink">Report submitted</h2>
          <p className="mt-2 max-w-[280px] text-body text-ink-2">
            Thanks for letting us know. We&rsquo;ll review within 24 hours.
          </p>
          <Button
            variant="secondary"
            size="md"
            className="mt-8"
            onClick={() => router.back()}
          >
            Done
          </Button>
        </div>
      </main>
    );
  }

  return (
    <main className="min-h-[100dvh] pb-[calc(76px+env(safe-area-inset-bottom))]">
      <header
        className="sticky top-0 z-30 border-b border-line bg-bg/85 backdrop-blur-xl"
        style={{ paddingTop: "env(safe-area-inset-top)" }}
      >
        <div className="flex items-center gap-1 px-2 pb-3 pt-3">
          <button
            type="button"
            aria-label="Back"
            onClick={() => router.back()}
            className="flex h-10 w-10 items-center justify-center rounded-full text-ink transition-colors duration-state ease-calm hover:bg-white/8 active:bg-white/12"
          >
            <ChevronLeft size={22} strokeWidth={2} />
          </button>
          <h1 className="text-title font-bold tracking-tight">Report</h1>
        </div>
      </header>

      <div className="pb-8">
        <section className="pt-6">
          <h2 className="px-4 pb-2 text-caption font-medium text-ink-3">What are you reporting?</h2>
          <div
            role="radiogroup"
            aria-label="Report type"
            className="divide-y divide-line border-y border-line bg-surface"
          >
            {reportTypes.map((t) => (
              <RadioRow
                key={t.id}
                label={t.label}
                active={type === t.id}
                onSelect={() => {
                  setType(t.id);
                  setReason(null);
                }}
              />
            ))}
          </div>
        </section>

        {type !== null && (
          <section className="pt-6">
            <h2 className="px-4 pb-2 text-caption font-medium text-ink-3">
              Why are you reporting this?
            </h2>
            <div
              role="radiogroup"
              aria-label="Report reason"
              className="divide-y divide-line border-y border-line bg-surface"
            >
              {reasons.map((r) => (
                <RadioRow
                  key={r.id}
                  label={r.label}
                  active={reason === r.id}
                  onSelect={() => setReason(r.id)}
                />
              ))}
            </div>
          </section>
        )}

        {type !== null && reason !== null && (
          <section className="pt-6">
            <h2 className="px-4 pb-2 text-caption font-medium text-ink-3">
              Tell us more <span className="text-ink-3">(optional)</span>
            </h2>
            <div className="border-y border-line bg-surface px-4 py-3">
              <textarea
                value={details}
                onChange={(e) => setDetails(e.target.value)}
                placeholder="Add any details that will help our review team"
                rows={4}
                maxLength={500}
                className="w-full resize-none bg-transparent text-body text-ink placeholder:text-ink-3 focus:outline-none"
              />
              <p className="mt-1 text-right text-micro text-ink-3">{details.length}/500</p>
            </div>
          </section>
        )}

        <div className="mt-8 px-4">
          <Button
            variant="primary"
            size="lg"
            fullWidth
            disabled={!canSubmit}
            onClick={handleSubmit}
          >
            Submit report
          </Button>
          <p className="mt-4 text-center text-caption text-ink-3">
            Reports are reviewed by our moderation team. False reports may affect your account.
          </p>
        </div>
      </div>
    </main>
  );
}
