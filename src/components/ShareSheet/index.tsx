"use client";

import { useState } from "react";
import { X } from "lucide-react";
import { Sheet } from "@/components/ui/Sheet";
import { useToast } from "@/components/ui/Toast";
import "@/features/ui/ui.css";
import { withAttribution as withAttributionLib } from "@/lib/share";
import { getShareTargets, type ShareTarget } from "./lib/shareTargets";
import { ShareTargets } from "./parts/ShareTargets";
import { ShareActions } from "./parts/ShareActions";

type ShareSheetProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  url: string;
  context?: string;
  creatorHandle?: string | null;
  videoId?: string | null;
  playbackUrl?: string | null;
  onReport?: () => void;
};

function withAttribution(url: string, source: string, creatorHandle?: string | null): string {
  return withAttributionLib(url, source, creatorHandle);
}

export function ShareSheet({ open, onOpenChange, title, url, context, creatorHandle, videoId, playbackUrl, onReport }: ShareSheetProps) {
  const { toast } = useToast();
  const [downloading, setDownloading] = useState(false);

  const copyLink = async () => {
    try {
      if (typeof navigator !== "undefined" && navigator.clipboard) {
        await navigator.clipboard.writeText(withAttribution(url, "copy", creatorHandle));
        toast("Link copied");
      } else {
        toast("Copy unavailable");
      }
    } catch {
      toast("Copy unavailable");
    }
    onOpenChange(false);
  };

  const nativeShare = async () => {
    try {
      if (typeof navigator !== "undefined" && navigator.share) {
        await navigator.share({ title: context ? `${context}\n${title}` : title, url: withAttribution(url, "native", creatorHandle) });
      } else {
        await copyLink();
        return;
      }
    } catch {
      return;
    }
    onOpenChange(false);
  };

  const onPick = (target: ShareTarget) => {
    if (target.id === "copy") {
      void copyLink();
      return;
    }
    if (target.id === "more") {
      void nativeShare();
      return;
    }
    const href = target.build(url, title, context);
    if (href) {
      window.open(href, "_blank", "noopener,noreferrer");
    }
    onOpenChange(false);
  };

  const shareTargets = getShareTargets(creatorHandle);

  const handleWatermarkDownload = async () => {
    if (!videoId || !playbackUrl) {
      toast("Download unavailable");
      return;
    }
    setDownloading(true);
    try {
      const res = await fetch(`/api/videos/${encodeURIComponent(videoId)}/watermark`);
      const json = await res.json().catch(() => null);
      const watermarkedUrl: string | undefined = json?.watermarkedUrl ?? playbackUrl;
      const watermarkText: string = json?.watermarkText ?? `getnayi.com \u00B7 @${creatorHandle ?? "creator"}`;
      if (watermarkedUrl) {
        const a = document.createElement("a");
        a.href = watermarkedUrl;
        a.download = `getnayi-${videoId}.mp4`;
        a.target = "_blank";
        a.rel = "noopener noreferrer";
        document.body.appendChild(a);
        a.click();
        a.remove();
        const blob = new Blob([`${watermarkText}\nSource: ${withAttribution(url, "download", creatorHandle)}\n`], { type: "text/plain" });
        const sideUrl = URL.createObjectURL(blob);
        const b = document.createElement("a");
        b.href = sideUrl;
        b.download = `getnayi-${videoId}-attribution.txt`;
        document.body.appendChild(b);
        b.click();
        b.remove();
        URL.revokeObjectURL(sideUrl);
        toast("Download started \u00B7 Getnayi par dekha");
      }
    } catch {
      toast("Download failed");
    } finally {
      setDownloading(false);
      onOpenChange(false);
    }
  };

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <div style={{ padding: "4px 20px 24px" }}>
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 16 }}>
          <h2 style={{ fontSize: 17, fontWeight: 600, color: "#FFFFFF" }}>Share</h2>
          <button type="button" aria-label="Close" onClick={() => onOpenChange(false)} className="ui-sheet-close">
            <X size={17} strokeWidth={1.75} />
          </button>
        </div>

        {context && (
          <div style={{ marginBottom: 16, borderRadius: 12, border: "1px solid rgba(255,255,255,.08)", background: "#111318", padding: 14 }}>
            <p style={{ fontSize: 11, color: "rgba(255,255,255,.48)" }}>Message preview</p>
            <p style={{ marginTop: 4, fontSize: 12, color: "#FFFFFF" }}>{context}</p>
            <p style={{ marginTop: 2, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", fontSize: 11, color: "rgba(255,255,255,.48)" }}>{title}</p>
          </div>
        )}

        <ShareTargets shareTargets={shareTargets} onPick={onPick} />

        <ShareActions
          videoId={videoId}
          playbackUrl={playbackUrl}
          downloading={downloading}
          onWatermarkDownload={handleWatermarkDownload}
          onSave={() => {
            toast("Video saved");
            onOpenChange(false);
          }}
          onNotInterested={() => {
            toast("We'll show fewer videos like this");
            onOpenChange(false);
          }}
          onReportAction={() => {
            onOpenChange(false);
            onReport?.();
          }}
          onCancel={() => onOpenChange(false)}
        />
      </div>
    </Sheet>
  );
}
