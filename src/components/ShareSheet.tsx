"use client";

import { useState } from "react";
import { Link2, MessageCircle, Send, AtSign, Mail, Share2, X, Bookmark, EyeOff, Flag, Download } from "lucide-react";
import { Sheet } from "@/components/ui/Sheet";
import { useToast } from "@/components/ui/Toast";
import "@/features/ui/ui.css";
import { withAttribution as withAttributionLib } from "@/lib/share";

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


type ShareTarget = {
  id: string;
  label: string;
  icon: React.ReactNode;
  build: (url: string, title: string, context?: string) => string | null;
};

function withAttribution(url: string, source: string, creatorHandle?: string | null): string {
  return withAttributionLib(url, source, creatorHandle);
}

function waText(title: string, url: string, context?: string): string {
  const parts = context ? [context, "", title, url] : [title, url];
  return parts.join("\n");
}

function getShareTargets(creatorHandle?: string | null): ShareTarget[] {
  return [
    {
      id: "copy",
      label: "Copy Link",
      icon: <Link2 size={22} strokeWidth={1.75} />,
      build: () => null,
    },
    {
      id: "whatsapp",
      label: "WhatsApp",
      icon: <MessageCircle size={22} strokeWidth={1.75} />,
      build: (url, title, context) =>
        `https://wa.me/?text=${encodeURIComponent(waText(title, withAttribution(url, "wa", creatorHandle), context))}`,
    },
    {
      id: "telegram",
      label: "Telegram",
      icon: <Send size={22} strokeWidth={1.75} />,
      build: (url, title, context) =>
        `https://t.me/share/url?url=${encodeURIComponent(withAttribution(url, "tg", creatorHandle))}&text=${encodeURIComponent(context ? `${context}\n${title}` : title)}`,
    },
    {
      id: "twitter",
      label: "Twitter/X",
      icon: <AtSign size={22} strokeWidth={1.75} />,
      build: (url, title) =>
        `https://twitter.com/intent/tweet?url=${encodeURIComponent(withAttribution(url, "x", creatorHandle))}&text=${encodeURIComponent(title)}`,
    },
    {
      id: "messages",
      label: "Messages",
      icon: <MessageCircle size={22} strokeWidth={1.75} />,
      build: (url, title, context) =>
        `sms:?&body=${encodeURIComponent(waText(title, withAttribution(url, "sms", creatorHandle), context))}`,
    },
    {
      id: "email",
      label: "Email",
      icon: <Mail size={22} strokeWidth={1.75} />,
      build: (url, title, context) =>
        `mailto:?subject=${encodeURIComponent(title)}&body=${encodeURIComponent(context ? `${context}\n\n${withAttribution(url, "mail", creatorHandle)}` : withAttribution(url, "mail", creatorHandle))}`,
    },
    {
      id: "more",
      label: "More",
      icon: <Share2 size={22} strokeWidth={1.75} />,
      build: () => null,
    },
  ];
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
          <h2 style={{ fontSize: 17, fontWeight: 600, color: "#F4F5F7" }}>Share</h2>
          <button type="button" aria-label="Close" onClick={() => onOpenChange(false)} className="ui-sheet-close">
            <X size={17} strokeWidth={1.75} />
          </button>
        </div>

        {context && (
          <div style={{ marginBottom: 16, borderRadius: 12, border: "1px solid rgba(255,255,255,.08)", background: "#14171C", padding: 14 }}>
            <p style={{ fontSize: 11, color: "rgba(244,245,247,.46)" }}>Message preview</p>
            <p style={{ marginTop: 4, fontSize: 12, color: "#F4F5F7" }}>{context}</p>
            <p style={{ marginTop: 2, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", fontSize: 11, color: "rgba(244,245,247,.46)" }}>{title}</p>
          </div>
        )}

        <div style={{ display: "grid", gridTemplateColumns: "repeat(4,1fr)", columnGap: 8, rowGap: 20 }}>
          {shareTargets.map((t) => (
            <button key={t.id} type="button" onClick={() => onPick(t)} style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 6, background: "transparent", border: 0, cursor: "pointer" }}>
              <span className="ui-share-icon">{t.icon}</span>
              <span style={{ fontSize: 11, color: "rgba(244,245,247,.46)" }}>{t.label}</span>
            </button>
          ))}
        </div>

        <div style={{ marginTop: 20, borderTop: "1px solid rgba(255,255,255,.08)", paddingTop: 8 }}>
          {videoId && playbackUrl && (
            <button type="button" onClick={handleWatermarkDownload} disabled={downloading} className="ui-share-btn" style={{ opacity: downloading ? 0.5 : 1 }}>
              <Download size={18} strokeWidth={1.75} style={{ color: "rgba(244,245,247,.72)" } as React.CSSProperties} />
              {downloading ? "Preparing..." : "Save with watermark \u00B7 Download \u00B7 Getnayi par dekha"}
            </button>
          )}
          <button
            type="button"
            onClick={() => {
              toast("Video saved");
              onOpenChange(false);
            }}
            className="ui-share-btn"
          >
            <Bookmark size={18} strokeWidth={1.75} style={{ color: "rgba(244,245,247,.72)" } as React.CSSProperties} />
            Save Video
          </button>
          <button
            type="button"
            onClick={() => {
              toast("We'll show fewer videos like this");
              onOpenChange(false);
            }}
            className="ui-share-btn"
          >
            <EyeOff size={18} strokeWidth={1.75} style={{ color: "rgba(244,245,247,.72)" } as React.CSSProperties} />
            Not Interested
          </button>
          <button
            type="button"
            onClick={() => {
              onOpenChange(false);
              onReport?.();
            }}
            className="ui-share-btn"
          >
            <Flag size={18} strokeWidth={1.75} style={{ color: "#FE2C55" }} />
            <span style={{ color: "#FE2C55" }}>Report</span>
          </button>
        </div>

        <button type="button" onClick={() => onOpenChange(false)} style={{ marginTop: 16, width: "100%", height: 44, borderRadius: 999, border: 0, background: "#1B1F26", color: "#F4F5F7", fontSize: 13, fontWeight: 600, cursor: "pointer" }}>
          Cancel
        </button>
      </div>
    </Sheet>
  );
}
