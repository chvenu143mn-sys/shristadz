"use client";

import { ReportSheet as UnifiedReportSheet, type ReportableType } from "@/components/ReportSheet";

type ReportSheetProps = {
  videoId?: string | null;
  productId?: string | null;
  commentId?: string | null;
  profileId?: string | null;
  creatorId?: string | null;
  messageId?: string | null;
  onOpenChange: (open: boolean) => void;
};

/**
 * Feed-flavoured wrapper around the unified ReportSheet. Resolves which
 * single target is active (exactly one id must be set) and stays closed
 * when none is  -  previously this mounted always-open variants.
 */
export function ReportSheet({
  videoId,
  productId,
  commentId,
  profileId,
  creatorId,
  messageId,
  onOpenChange,
}: ReportSheetProps) {
  const pairs: Array<[string | null | undefined, ReportableType]> = [
    [videoId, "video"],
    [productId, "product"],
    [commentId, "comment"],
    [profileId, "profile"],
    [creatorId, "creator"],
    [messageId, "message"],
  ];
  const active = pairs.find(([id]) => !!id);
  if (!active) return null;

  const [id, type] = active as [string, ReportableType];
  return (
    <UnifiedReportSheet
      open
      onOpenChange={onOpenChange}
      target={{ id, type }}
    />
  );
}
