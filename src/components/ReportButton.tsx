"use client";

import { useState } from "react";
import { Flag } from "lucide-react";
import { cn } from "@/utils/cn";
import { ReportSheet } from "@/components/ReportSheet";
import { REPORT_REASONS } from "@/lib/report-reasons";

type ReportableContent = {
  id: string;
  type: "video" | "comment" | "product" | "profile" | "creator" | "message";
  title?: string;
};

type ReportButtonProps = {
  target: ReportableContent;
  className?: string;
  variant?: "inline" | "menu" | "button";
  onOpenChange?: (open: boolean) => void;
};

export function ReportButton({ target, className, variant = "button", onOpenChange }: ReportButtonProps) {
  const [sheetOpen, setSheetOpen] = useState(false);

  if (!target) return null;

  const handleOpen = () => {
    setSheetOpen(true);
    onOpenChange?.(true);
  };
  const handleClose = () => {
    setSheetOpen(false);
    onOpenChange?.(false);
  };

  if (variant === "inline") {
    return (
      <>
        <button
          type="button"
          onClick={handleOpen}
          className={cn(
            "flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-sm font-medium text-ink-2 hover:bg-white/5 transition-colors",
            className
          )}
          aria-label={`Report ${target.type}`}
        >
          <Flag size={16} strokeWidth={2} className="text-ink-2" />
          <span className="hidden sm:inline">Report</span>
        </button>
        {sheetOpen && (
          <ReportSheet target={target} onOpenChange={handleClose} />
        )}
      </>
    );
  }

  if (variant === "menu") {
    return (
      <>
        <button
          type="button"
          onClick={handleOpen}
          className={cn(
            "relative flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-sm font-medium text-ink-2 hover:bg-white/5 transition-colors",
            className
          )}
          aria-label={`Report ${target.type}`}
        >
          <Flag size={16} strokeWidth={2} className="text-ink-2" />
          <span className="hidden sm:inline">Report</span>
        </button>
        {sheetOpen && (
          <ReportSheet target={target} onOpenChange={handleClose} />
        )}
      </>
    );
  }

  return (
    <>
      <button
        type="button"
        onClick={handleOpen}
        className={cn(
          "flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-sm font-medium text-ink-2 hover:bg-white/5 transition-colors",
          className
        )}
        aria-label={`Report ${target.type}`}
      >
        <Flag size={16} strokeWidth={2} className="text-ink-2" />
        <span className="hidden sm:inline">Report</span>
      </button>
      {sheetOpen && (
        <ReportSheet target={target} onOpenChange={handleClose} />
      )}
    </>
  );
}

export { REPORT_REASONS } from "@/lib/report-reasons";