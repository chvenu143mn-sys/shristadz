"use client";

import { useState } from "react";
import { Flag, ChevronRight, X, Loader2, ImagePlus, CheckCircle2, AlertCircle, ExternalLink } from "lucide-react";
import { Sheet } from "@/components/ui/Sheet";
import { Button } from "@/components/ui/Button";
import { cn } from "@/utils/cn";
import { REPORT_REASONS } from "@/lib/report-reasons";
import { useToast } from "@/components/ui/Toast";

type ReportableType = "video" | "comment" | "product" | "profile" | "creator" | "message";

type ReportSheetProps = {
  target: {
    id: string;
    type: ReportableType;
    title?: string;
  };
  onOpenChange: (open: boolean) => void;
};

const COPYRIGHT_REASONS = ["copyright", "ip"] as const;

export function ReportSheet({ target, onOpenChange }: ReportSheetProps) {
  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [selected, setSelected] = useState<string | null>(null);
  const [url, setUrl] = useState("");
  const [explanation, setExplanation] = useState("");
  const [proofName, setProofName] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const { toast } = useToast();

  const close = () => {
    setStep(1);
    setSelected(null);
    setUrl("");
    setExplanation("");
    setProofName(null);
    setError(null);
    onOpenChange(false);
  };

  const isCopyright = (id: string) => COPYRIGHT_REASONS.includes(id as any);

  const submitSimple = async (id: string) => {
    setLoading(true);
    try {
      const label = REPORT_REASONS.find((r) => r.id === id)?.label ?? "report";
      const response = await fetch("/api/reports", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ [target.type === "product" ? "productId" : target.type === "video" ? "videoId" : target.type === "comment" ? "commentId" : target.type === "profile" ? "profileId" : target.type === "creator" ? "creatorId" : "messageId"]: target.id, reason: id }),
      });
      if (!response.ok) {
        const err = await response.json().catch(() => ({ error: "Failed to submit report" }));
        throw new Error(err.error);
      }
      setStep(3);
      setTimeout(() => {
        toast(`${label} report submitted`);
        close();
      }, 1200);
    } catch (error) {
      setError("Failed to submit report");
      toast("Failed to submit report. Please try again.", "error");
    } finally {
      setLoading(false);
    }
  };

  const submitCopyright = async () => {
    if (!url.trim() || !explanation.trim()) {
      toast("Please add a URL and explanation");
      return;
    }
    setLoading(true);
    try {
      const response = await fetch("/api/reports", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ [target.type === "product" ? "productId" : "videoId"]: target.id, reason: "copyright", description: `${url}\n${explanation}` }),
      });
      if (!response.ok) {
        const err = await response.json().catch(() => ({ error: "Failed to submit report" }));
        throw new Error(err.error);
      }
      setStep(3);
      setTimeout(() => {
        toast("Copyright report submitted");
        close();
      }, 1400);
    } catch (error) {
      setError("Failed to submit report");
      toast("Failed to submit report. Please try again.", "error");
    } finally {
      setLoading(false);
    }
  };

  const pickReason = (id: string) => {
    setSelected(id);
    if (isCopyright(id)) {
      setStep(2);
    } else {
      submitSimple(id);
    }
  };

  return (
    <Sheet open onOpenChange={onOpenChange}>
      <div className="px-5 pb-6 pt-1">
        {step === 1 && (
          <>
            <div className="mb-4 flex items-center gap-2">
              <Flag size={16} strokeWidth={1.75} className="text-ink-2" />
              <h2 className="text-headline">{target.type === "product" ? "What&rsquo;s wrong with this product?" : "What&rsquo;s the issue?"}</h2>
            </div>
            <p className="mb-3 text-caption text-ink-3">
              {target.type === "product"
                ? "Help us understand what&rsquo;s wrong with this product. Your report is anonymous unless it&rsquo;s for copyright infringement."
                : "Help us understand what&rsquo;s wrong with this content. Your report is anonymous unless it&rsquo;s for copyright infringement."}
            </p>
            <ul className="space-y-1">
              {REPORT_REASONS.map((reason) => (
                <li key={reason.id}>
                  <button
                    type="button"
                    onClick={() => pickReason(reason.id)}
                    className={cn(
                      "fn-tab",
                      selected === reason.id ? "active" : "",
                      "flex items-center gap-2 px-3 py-2 rounded-lg w-full text-left"
                    )}
                    aria-pressed={selected === reason.id}
                  >
                    <span className="text-body font-medium text-ink">{reason.label}</span>
                  </button>
                </li>
              ))}
            </ul>
          </>
        )}

        {step === 2 && (
          <>
            <div className="mb-4 flex items-center gap-2">
              <Flag size={16} strokeWidth={1.75} className="text-ink-2" />
              <h2 className="text-headline">Copyright Report</h2>
            </div>
            <p className="mb-4 text-caption text-ink-3">
              Provide evidence of your ownership or authorized representation of the copyrighted content.
            </p>

            <label className="mb-1.5 block text-caption font-medium text-ink-2">
              URL to Original Content
            </label>
            <input
              value={url}
              onChange={(e) => setUrl(e.target.value)}
              placeholder="https://..."
              type="url"
              className="mb-4 h-12 w-full rounded-rmd border border-line bg-surface-2 px-4 text-body text-ink placeholder:text-ink-3 focus:border-line-strong focus:outline-none"
            />

            <label className="mb-1.5 block text-caption font-medium text-ink-2">
              Detailed Explanation
            </label>
            <textarea
              value={explanation}
              onChange={(e) => setExplanation(e.target.value)}
              placeholder="Describe the infringement and your ownership..."
              rows={5}
              className="mb-4 w-full resize-none rounded-rmd border border-line bg-surface-2 px-4 text-body text-ink placeholder:text-ink-3 focus:border-line-strong focus:outline-none"
            />

            <label className="mb-1.5 block text-caption font-medium text-ink-2">
              Proof of Ownership
            </label>
            <button
              type="button"
              onClick={() => setProofName("evidence.pdf")}
              className="flex w-full flex-col items-center justify-center gap-2 rounded-2xl border-2 border-dashed border-line bg-surface-2 px-6 py-8 text-center transition-colors duration-state ease-calm hover:border-line-strong"
            >
              <ImagePlus size={28} strokeWidth={1.75} className="text-ink-2" aria-hidden />
              <span className="text-body font-semibold text-ink">
                {proofName ? proofName : "Upload Proof"}
              </span>
              <span className="text-caption text-ink-3">
                License docs, ID, or original files (PDF, JPG, PNG)
              </span>
            </button>

            <Button
              fullWidth
              size="lg"
              className="mt-5"
              disabled={!url.trim() || !explanation.trim() || loading}
              onClick={submitCopyright}
            >
              Submit Report
              <ExternalLink size={16} strokeWidth={2.2} aria-hidden />
            </Button>
          </>
        )}

        {step === 3 && (
          <div className="flex flex-col items-center py-6 text-center">
            <div className="flex h-20 w-20 items-center justify-center rounded-full bg-surface-2 text-ink">
              <CheckCircle2 size={24} strokeWidth={1.75} fill="currentColor" />
            </div>
            <h2 className="mt-4 text-title font-bold text-ink">Report Submitted</h2>
            <p className="mt-2 text-body font-medium text-ink">Thank you for helping keep Getnayi safe.</p>
            <p className="mt-1 max-w-xs text-caption leading-relaxed text-ink-3">
              We review reports within 48 hours. You&rsquo;ll be notified if we need more information.
            </p>
            <Button
              fullWidth
              size="lg"
              variant="secondary"
              className="mt-6"
              onClick={close}
            >
              Done
            </Button>
          </div>
        )}
      </div>
    </Sheet>
  );
}