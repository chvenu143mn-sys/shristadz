"use client";

import { useState } from "react";
import { Flag, Check } from "lucide-react";
import { reportReasons } from "@/features/feed";
import { Sheet } from "@/components/ui/Sheet";
import { Button } from "@/components/ui/Button";
import { useToast } from "@/components/ui/Toast";
import { cn } from "@/utils/cn";

type ReportSheetProps = {
  videoId: string | null;
  onOpenChange: (open: boolean) => void;
};

export function ReportSheet({ videoId, onOpenChange }: ReportSheetProps) {
  const [selected, setSelected] = useState<string | null>(null);
  const [submitted, setSubmitted] = useState(false);
  const { toast } = useToast();

  const close = () => {
    setSelected(null);
    setSubmitted(false);
    onOpenChange(false);
  };

  const submit = () => {
    if (!selected) return;
    setSubmitted(true);
    setTimeout(() => {
      toast("Report submitted");
      close();
    }, 900);
  };

  return (
    <Sheet open={!!videoId} onOpenChange={onOpenChange}>
      <div className="px-5 pb-6 pt-1">
        <div className="mb-4 flex items-center gap-2">
          <Flag size={16} strokeWidth={1.75} className="text-ink-2" />
          <h2 className="text-headline">Report video</h2>
        </div>

        {submitted ? (
          <div className="flex flex-col items-center py-8 text-center">
            <div className="flex h-12 w-12 items-center justify-center rounded-full bg-accent-soft text-accent">
              <Check size={24} strokeWidth={2.2} />
            </div>
            <p className="mt-3 text-body font-medium text-ink">Thank you</p>
            <p className="mt-1 text-caption text-ink-3">We&rsquo;ll review your report shortly.</p>
          </div>
        ) : (
          <>
            <p className="mb-3 text-caption text-ink-3">Why are you reporting this?</p>
            <ul className="space-y-1">
              {reportReasons.map((r) => (
                <li key={r.id}>
                  <button
                    type="button"
                    onClick={() => setSelected(r.id)}
                    className={cn(
                      "flex w-full items-center justify-between rounded-rmd px-3 py-3 text-left transition-colors duration-state ease-calm",
                      selected === r.id ? "bg-accent-soft" : "hover:bg-white/5"
                    )}
                  >
                    <span>
                      <span className="block text-body font-medium text-ink">{r.label}</span>
                      <span className="block text-caption text-ink-3">{r.desc}</span>
                    </span>
                    <span
                      className={cn(
                        "flex h-5 w-5 shrink-0 items-center justify-center rounded-full border transition-colors duration-state ease-calm",
                        selected === r.id ? "border-accent bg-accent" : "border-line"
                      )}
                    >
                      {selected === r.id && <Check size={12} strokeWidth={2.6} className="text-accent-ink" />}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
            <Button
              fullWidth
              size="lg"
              className="mt-5"
              disabled={!selected}
              onClick={submit}
            >
              Submit report
            </Button>
          </>
        )}
      </div>
    </Sheet>
  );
}
