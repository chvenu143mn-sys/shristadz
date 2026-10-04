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
  onOpenChange?: (open: boolean) => void;
};

export function ReportButton({ target, className, onOpenChange }: ReportButtonProps) {
  const [sheetOpen, setSheetOpen] = useState(false);

  const handleOpen = () => {
    setSheetOpen(true);
    onOpenChange?.(true);
  };
  const handleClose = () => {
    setSheetOpen(false);
    onOpenChange?.(false);
  };

  const trigger = (extra?: string) => (
    <button
      type="button"
      onClick={handleOpen}
      className={cn(
        "flex items-center gap-1.5 px-3 py-1.5 min-h-[44px] rounded-lg text-sm font-medium text-ink-2 hover:bg-white/5 transition-colors",
        extra,
        className
      )}
      aria-label={`Report ${target.type}`}
    >
      <Flag size={16} strokeWidth={2} className="text-ink-2" />
      <span className="hidden sm:inline">Report</span>
    </button>
  );

  return (
    <>
      {trigger()}
      <ReportSheet open={sheetOpen} onOpenChange={handleClose} target={target} />
    </>
  );
}

export { REPORT_REASONS } from "@/lib/report-reasons";