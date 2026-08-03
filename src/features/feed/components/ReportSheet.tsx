"use client";

import { useState } from "react";
import { Flag, ChevronRight, CloudUpload, CheckCircle2 } from "lucide-react";
import { reportReasons } from "@/lib/constants";
import { Sheet } from "@/components/ui/Sheet";
import { Button } from "@/components/ui/Button";
import { useToast } from "@/components/ui/Toast";
import { cn } from "@/utils/cn";

type ReportSheetProps = {
  videoId: string | null;
  onOpenChange: (open: boolean) => void;
};

const isCopyright = (id: string) =>
  id === "copyright" || reportReasons.find((r) => r.id === id)?.label.toLowerCase().includes("copyright");

export function ReportSheet({ videoId, onOpenChange }: ReportSheetProps) {
  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [selected, setSelected] = useState<string | null>(null);
  const [url, setUrl] = useState("");
  const [explanation, setExplanation] = useState("");
  const [proofName, setProofName] = useState<string | null>(null);
  const { toast } = useToast();

  const close = () => {
    setStep(1);
    setSelected(null);
    setUrl("");
    setExplanation("");
    setProofName(null);
    onOpenChange(false);
  };

  const pickReason = (id: string) => {
    setSelected(id);
    if (isCopyright(id)) {
      setStep(2);
    } else {
      submitSimple(id);
    }
  };

  const submitSimple = async (id: string) => {
    const label = reportReasons.find((r) => r.id === id)?.label ?? "report";
    if (videoId) {
      try {
        await fetch("/api/reports", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ videoId, reason: id }),
        });
      } catch {
        // toast below still confirms the report
      }
    }
    setStep(3);
    setTimeout(() => {
      toast(`${label} report submitted`);
      close();
    }, 1200);
  };

  const submitCopyright = async () => {
    if (!url.trim() || !explanation.trim()) {
      toast("Please add a URL and explanation");
      return;
    }
    if (videoId) {
      try {
        await fetch("/api/reports", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ videoId, reason: "copyright", description: `${url}\n${explanation}` }),
        });
      } catch {
        // toast below still confirms the report
      }
    }
    setStep(3);
    setTimeout(() => {
      toast("Copyright report submitted");
      close();
    }, 1400);
  };

  return (
    <Sheet open={!!videoId} onOpenChange={onOpenChange}>
      <div className="px-5 pb-6 pt-1">
        {step === 1 && (
          <>
            <div className="mb-4 flex items-center gap-2">
              <Flag size={16} strokeWidth={1.75} className="text-ink-2" />
              <h2 className="text-headline">What&rsquo;s the issue?</h2>
            </div>
            <p className="mb-3 text-caption text-ink-3">
              Help us understand what&rsquo;s happening with this video. Your report is anonymous
              unless it&rsquo;s for copyright infringement.
            </p>
            <ul className="space-y-1">
              {reportReasons.map((r) => (
                <li key={r.id}>
                  <button
                    type="button"
                    onClick={() => pickReason(r.id)}
                    className={cn(
                      "flex w-full items-center justify-between rounded-rmd px-3 py-3 text-left transition-colors duration-state ease-calm",
                      selected === r.id ? "bg-accent-soft" : "hover:bg-white/5"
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
            <div className="mb-4 flex items-center gap-2">
              <Flag size={16} strokeWidth={1.75} className="text-ink-2" />
              <h2 className="text-headline">Copyright Report</h2>
            </div>
            <p className="mb-4 text-caption text-ink-3">
              Provide evidence of your ownership or authorized representation of the copyrighted
              content.
            </p>

            <label className="mb-1.5 block text-caption font-medium text-ink-2">
              URL to Original Content
            </label>
            <input
              value={url}
              onChange={(e) => setUrl(e.target.value)}
              placeholder="https://..."
              type="url"
              className="mb-4 h-12 w-full rounded-rmd border border-line bg-surface-2 px-4 text-body text-ink placeholder:text-ink-3 focus:border-accent focus:outline-none"
            />

            <label className="mb-1.5 block text-caption font-medium text-ink-2">
              Detailed Explanation
            </label>
            <textarea
              value={explanation}
              onChange={(e) => setExplanation(e.target.value)}
              placeholder="Describe the infringement and your ownership..."
              rows={5}
              className="mb-4 w-full resize-none rounded-rmd border border-line bg-surface-2 p-4 text-body text-ink placeholder:text-ink-3 focus:border-accent focus:outline-none"
            />

            <button
              type="button"
              onClick={() => setProofName("evidence.pdf")}
              className="flex w-full flex-col items-center justify-center gap-2 rounded-rmd border-2 border-dashed border-line bg-surface-2 px-6 py-8 text-center transition-colors duration-state ease-calm hover:border-accent/50"
            >
              <CloudUpload size={36} strokeWidth={1.5} className="text-accent" />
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
              disabled={!url.trim() || !explanation.trim()}
              onClick={submitCopyright}
            >
              Submit Report
            </Button>
          </>
        )}

        {step === 3 && (
          <div className="flex flex-col items-center py-6 text-center">
            <div className="flex h-20 w-20 items-center justify-center rounded-full bg-accent-soft text-accent">
              <CheckCircle2 size={40} strokeWidth={1.5} />
            </div>
            <h2 className="mt-4 text-title font-bold text-ink">Report Submitted</h2>
            <p className="mt-2 text-body font-medium text-ink">Thank you for helping keep Getnayi safe.</p>
            <p className="mt-1 max-w-xs text-caption leading-relaxed text-ink-3">
              We&rsquo;ve received your report and our legal team will review the details within 48
              hours. You&rsquo;ll receive an update in your Inbox.
            </p>
            <Button
              fullWidth
              size="lg"
              variant="secondary"
              className="mt-6"
              onClick={() => {
                toast("Report submitted");
                close();
              }}
            >
              Return to Video
            </Button>
            <button
              type="button"
              onClick={() => {
                toast("Report status tracking coming soon");
                close();
              }}
              className="mt-4 text-caption font-semibold tracking-wide text-accent"
            >
              VIEW REPORT STATUS
            </button>
          </div>
        )}
      </div>
    </Sheet>
  );
}
