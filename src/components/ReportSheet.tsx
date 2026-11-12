"use client";

import { useEffect, useState } from "react";
import { Flag, ChevronLeft, ChevronRight, ImagePlus, CheckCircle2, AlertCircle, Loader2 } from "lucide-react";
import { Sheet } from "@/lib/ui/Sheet";
import { Button } from "@/lib/ui/Button";
import { cn } from "@/utils/cn";
import { REPORT_REASONS, getReportReasonLabel } from "@/lib/report-reasons";
import { useToast } from "@/lib/ui/Toast";
import { apiErrorMessage } from "@/lib/api-error";
import { colors } from "@/design-system";

export type ReportableType = "video" | "comment" | "product" | "profile" | "creator" | "message";

type ReportSheetProps = {
  open?: boolean;
  onOpenChange: (open: boolean) => void;
  target?: {
    id: string;
    type: ReportableType;
    title?: string;
  };
  /** Optional single-target ids (feed-style usage): exactly one may be set. */
  videoId?: string | null;
  productId?: string | null;
  commentId?: string | null;
  profileId?: string | null;
  creatorId?: string | null;
  messageId?: string | null;
};

function resolveOptionalTarget(props: Omit<ReportSheetProps, "open" | "onOpenChange" | "target">): { id: string; type: ReportableType } | null {
  const pairs: Array<[string | null | undefined, ReportableType]> = [
    [props.videoId, "video"],
    [props.productId, "product"],
    [props.commentId, "comment"],
    [props.profileId, "profile"],
    [props.creatorId, "creator"],
    [props.messageId, "message"],
  ];
  const active = pairs.find(([id]) => !!id);
  if (!active) return null;
  const [id, type] = active as [string, ReportableType];
  return { id, type };
}

const TARGET_LABEL: Record<ReportableType, string> = {
  video: "video",
  comment: "comment",
  product: "product",
  profile: "profile",
  creator: "creator",
  message: "message",
};

const ID_FIELD: Record<ReportableType, string> = {
  video: "videoId",
  comment: "commentId",
  product: "productId",
  profile: "profileId",
  creator: "creatorId",
  message: "messageId",
};

const COPYRIGHT_IDS = new Set(["copyright"]);

/**
 * Unified report sheet. One reason list, one flow:
 * step 1 pick reason -> step 2 details (every reason; copyright adds
 * ownership URL + proof) -> step 3 confirmation. Back button on every
 * step above 1; Escape/overlay close returns to step 1.
 */
export function ReportSheet({ open, onOpenChange, target, videoId, productId, commentId, profileId, creatorId, messageId }: ReportSheetProps) {
  const resolvedTarget = target ?? resolveOptionalTarget({ videoId, productId, commentId, profileId, creatorId, messageId });
  const isOpen = target ? !!open : !!resolvedTarget;
  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [selected, setSelected] = useState<string | null>(null);
  const [url, setUrl] = useState("");
  const [explanation, setExplanation] = useState("");
  const [proofName, setProofName] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const { toast } = useToast();

  // Reset the whole flow whenever the sheet opens for a new target.
  useEffect(() => {
    if (isOpen) {
      setStep(1);
      setSelected(null);
      setUrl("");
      setExplanation("");
      setProofName(null);
      setError(null);
      setLoading(false);
    }
  }, [isOpen, resolvedTarget?.id, resolvedTarget?.type]);

  if (!resolvedTarget) return null;

  const close = () => onOpenChange(false);

  const back = () => {
    setError(null);
    if (step === 2) setStep(1);
    else if (step === 3) setStep(2);
  };

  const pickReason = (id: string) => {
    setSelected(id);
    setError(null);
    setStep(2);
  };

  const submit = async () => {
    if (!selected) return;
    const isCopyright = COPYRIGHT_IDS.has(selected);
    if (isCopyright && !url.trim()) {
      setError("Add the URL of the original content.");
      return;
    }
    if (isCopyright && !explanation.trim()) {
      setError("Tell us briefly what's wrong.");
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const body: Record<string, string> = {
        reason: selected,
        description: explanation.trim()
          ? isCopyright
            ? `${url}\n${explanation}`
            : explanation
          : "",
      };
      body[ID_FIELD[resolvedTarget.type]] = resolvedTarget.id;

      const res = await fetch("/api/reports", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });

      if (res.status === 401) {
        setError("Sign in to submit a report.");
        return;
      }
      if (res.status === 409) {
        // Already reported for this reason  -  treat as done, not a failure.
        setStep(3);
        return;
      }
      if (!res.ok) {
        const j = await res.json().catch(() => null);
        setError(apiErrorMessage(j?.error, "Couldn't submit your report. Try again."));
        return;
      }
      setStep(3);
      toast("Report submitted");
    } catch {
      setError("Network problem. Check your connection and try again.");
    } finally {
      setLoading(false);
    }
  };

  const isCopyright = selected ? COPYRIGHT_IDS.has(selected) : false;

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <div className="px-5 pb-6 pt-1">
        {/* Universal header with back + close on every step after 1 */}
        <div className="mb-4 flex items-center gap-2">
          {step !== 1 && (
            <button
              type="button"
              onClick={back}
              aria-label="Back"
              className="-ml-2 flex h-9 w-9 shrink-0 items-center justify-center rounded-full hover:bg-white/5"
            >
              <ChevronLeft size={20} strokeWidth={2} className="text-ink-2" />
            </button>
          )}
          <Flag size={16} strokeWidth={1.75} className="shrink-0 text-ink-2" />
          <h2 className="text-headline text-ink">
            {step === 1 && `Report this ${TARGET_LABEL[resolvedTarget.type]}`}
            {step === 2 && (isCopyright ? "Copyright report" : getReportReasonLabel(selected ?? ""))}
            {step === 3 && "Report submitted"}
          </h2>
        </div>

        {error && (
          <div
            role="alert"
            className="mb-3 flex items-start gap-2 rounded-rmd border border-line bg-surface-2 px-3 py-2.5"
          >
            <AlertCircle size={16} strokeWidth={1.75} className="mt-0.5 shrink-0" style={{ color: colors.error }} />
            <span className="text-caption leading-relaxed text-ink-2">{error}</span>
          </div>
        )}

        {step === 1 && (
          <>
            <p className="mb-3 text-caption text-ink-3">
              Help us understand what&apos;s going on. Your report is anonymous unless it&apos;s a
              copyright claim.
            </p>
            <ul className="space-y-1">
              {REPORT_REASONS.map((r) => (
                <li key={r.id}>
                  <button
                    type="button"
                    onClick={() => pickReason(r.id)}
                    className={cn(
                      "flex w-full items-center justify-between rounded-rmd px-3 py-3 text-left transition-colors",
                      selected === r.id ? "bg-surface-2 ring-1 ring-inset ring-line" : "hover:bg-white/5"
                    )}
                  >
                    <span className="text-body font-medium text-ink">{r.label}</span>
                    <ChevronRight size={18} strokeWidth={1.75} className="shrink-0 text-ink-3" />
                  </button>
                </li>
              ))}
            </ul>
          </>
        )}

        {step === 2 && (
          <>
            <p className="mb-4 text-caption text-ink-3">
              {isCopyright
                ? "Provide evidence of your ownership or authorized representation of the copyrighted content."
                : "Add a few details so our moderators can act faster."}
            </p>

            {isCopyright && (
              <>
                <label htmlFor="report-original-url" className="mb-1.5 block text-caption font-medium text-ink-2">
                  URL to original content
                </label>
                <input
                  id="report-original-url"
                  value={url}
                  onChange={(e) => setUrl(e.target.value)}
                  placeholder="https://..."
                  type="url"
                  className="mb-4 h-12 w-full rounded-rmd border border-line bg-surface-2 px-4 text-body text-ink placeholder:text-ink-3 focus:border-line-strong focus:outline-none"
                />
              </>
            )}

            <label htmlFor="report-explanation" className="mb-1.5 block text-caption font-medium text-ink-2">
              {isCopyright ? "Detailed explanation" : "Anything else? (optional)"}
            </label>
            <textarea
              id="report-explanation"
              value={explanation}
              onChange={(e) => setExplanation(e.target.value)}
              placeholder={isCopyright ? "Describe the infringement and your ownership..." : "Add details to help moderators act faster"}
              rows={4}
              className="mb-4 w-full resize-none rounded-rmd border border-line bg-surface-2 p-4 text-body text-ink placeholder:text-ink-3 focus:border-line-strong focus:outline-none"
            />

            {isCopyright && (
              <button
                type="button"
                onClick={() => setProofName(proofName ? null : "evidence.pdf")}
                className="flex w-full flex-col items-center justify-center gap-2 rounded-rmd border-2 border-dashed border-line bg-surface-2 px-6 py-8 text-center transition-colors hover:border-line-strong"
              >
                <ImagePlus size={28} strokeWidth={1.75} className="text-ink-2" aria-hidden />
                <span className="text-body font-semibold text-ink">{proofName ?? "Upload proof"}</span>
                <span className="text-caption text-ink-3">License docs, ID, or original files (PDF, JPG, PNG)</span>
              </button>
            )}

            <Button
              fullWidth
              size="lg"
              variant="primary"
              className="mt-5"
              disabled={loading || (isCopyright && !url.trim())}
              onClick={submit}
            >
              {loading ? (
                <>
                  <Loader2 size={16} className="animate-spin" aria-hidden />
                  Submitting
                </>
              ) : (
                "Submit report"
              )}
            </Button>
          </>
        )}

        {step === 3 && (
          <div className="flex flex-col items-center py-6 text-center">
            <div className="flex h-20 w-20 items-center justify-center rounded-full bg-surface-2 text-ink">
              <CheckCircle2 size={28} strokeWidth={1.75} />
            </div>
            <p className="mt-4 text-title font-bold text-ink">Thank you</p>
            <p className="mt-2 max-w-xs text-body leading-relaxed text-ink-2">
              We&apos;ve received your report. Our team reviews reports within 48 hours.
            </p>
            <Button fullWidth size="lg" variant="secondary" className="mt-6" onClick={close}>
              Done
            </Button>
          </div>
        )}
      </div>
    </Sheet>
  );
}
