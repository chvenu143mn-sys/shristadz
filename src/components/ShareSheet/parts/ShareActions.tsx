"use client";

import { Download, Bookmark, EyeOff, Flag } from "lucide-react";
import { colors } from "@/design-system";

type ShareActionsProps = {
  videoId?: string | null;
  playbackUrl?: string | null;
  downloading: boolean;
  onWatermarkDownload: () => void;
  onSave: () => void;
  onNotInterested: () => void;
  onReportAction: () => void;
  onCancel: () => void;
};

export function ShareActions({ videoId, playbackUrl, downloading, onWatermarkDownload, onSave, onNotInterested, onReportAction, onCancel }: ShareActionsProps) {
  return (
    <>
      <div style={{ marginTop: 20, borderTop: "1px solid var(--color-line)", paddingTop: 8 }}>
        {videoId && playbackUrl && (
          <button type="button" onClick={onWatermarkDownload} disabled={downloading} className="ui-share-btn" style={{ opacity: downloading ? 0.5 : 1 }}>
            <Download size={18} strokeWidth={1.75} style={{ color: "var(--color-ink2)" } as React.CSSProperties} />
            {downloading ? "Preparing..." : "Save with watermark \u00B7 Download \u00B7 Getnayi par dekha"}
          </button>
        )}
        <button type="button" onClick={onSave} className="ui-share-btn">
          <Bookmark size={18} strokeWidth={1.75} style={{ color: "var(--color-ink2)" } as React.CSSProperties} />
          Save Video
        </button>
        <button type="button" onClick={onNotInterested} className="ui-share-btn">
          <EyeOff size={18} strokeWidth={1.75} style={{ color: "var(--color-ink2)" } as React.CSSProperties} />
          Not Interested
        </button>
        <button type="button" onClick={onReportAction} className="ui-share-btn">
          <Flag size={18} strokeWidth={1.75} style={{ color: colors.like }} />
          <span style={{ color: colors.like }}>Report</span>
        </button>
      </div>

      <button type="button" onClick={onCancel} style={{ marginTop: 16, width: "100%", height: 44, borderRadius: "var(--radius-full)", border: 0, background: colors.surface2, color: colors.ink, fontSize: 13, fontWeight: 600, cursor: "pointer" }}>
        Cancel
      </button>
    </>
  );
}
