"use client";

import { useState } from "react";
import { Link2, MessageCircle, Send, AtSign, Mail, Share2, X, Bookmark, EyeOff, Flag, Download } from "lucide-react";
import { Sheet } from "@/components/ui/Sheet";
import { useToast } from "@/components/ui/Toast";
import { cn } from "@/utils/cn";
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
      <div className="px-5 pb-6 pt-1">
        <div className="mb-4 flex items-center justify-between">
          <h2 className="text-headline">Share</h2>
          <button
            type="button"
            aria-label="Close"
            onClick={() => onOpenChange(false)}
            className="flex h-11 w-11 items-center justify-center rounded-full text-ink-3 transition-colors duration-state ease-calm hover:bg-white/8 hover:text-ink"
          >
            <X size={17} strokeWidth={1.75} />
          </button>
        </div>

        {context && (
          <div className="mb-4 rounded-rmd border border-line bg-surface p-3.5">
            <p className="text-micro text-ink-3">Message preview</p>
            <p className="mt-1 text-caption text-ink">{context}</p>
            <p className="mt-0.5 truncate text-micro text-ink-3">{title}</p>
          </div>
        )}

        <div className="grid grid-cols-4 gap-x-2 gap-y-5">
          {shareTargets.map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => onPick(t)}
              className="group flex flex-col items-center gap-1.5"
            >
              <span
                className={cn(
                  "flex h-14 w-14 items-center justify-center rounded-full bg-surface-2 text-ink-2",
                  "transition-colors duration-state ease-calm group-hover:bg-white/12 group-hover:text-ink group-active:scale-90"
                )}
              >
                {t.icon}
              </span>
              <span className="text-micro text-ink-3 transition-colors duration-state ease-calm group-hover:text-ink-2">
                {t.label}
              </span>
            </button>
          ))}
        </div>

        <div className="mt-5 border-t border-line pt-2">
          {videoId && playbackUrl && (
            <button
              type="button"
              onClick={handleWatermarkDownload}
              disabled={downloading}
              className="flex w-full items-center gap-3 rounded-rmd px-2 py-3 text-left text-body text-ink transition-colors duration-state ease-calm hover:bg-white/5 disabled:opacity-50"
            >
              <Download size={18} strokeWidth={1.75} className="text-ink-2" />
              {downloading ? "Preparing..." : "Save with watermark \u00B7 Download \u00B7 Getnayi par dekha"}
            </button>
          )}
          <button
            type="button"
            onClick={() => {
              toast("Video saved");
              onOpenChange(false);
            }}
            className="flex w-full items-center gap-3 rounded-rmd px-2 py-3 text-left text-body text-ink transition-colors duration-state ease-calm hover:bg-white/5"
          >
            <Bookmark size={18} strokeWidth={1.75} className="text-ink-2" />
            Save Video
          </button>
          <button
            type="button"
            onClick={() => {
              toast("We'll show fewer videos like this");
              onOpenChange(false);
            }}
            className="flex w-full items-center gap-3 rounded-rmd px-2 py-3 text-left text-body text-ink transition-colors duration-state ease-calm hover:bg-white/5"
          >
            <EyeOff size={18} strokeWidth={1.75} className="text-ink-2" />
            Not Interested
          </button>
          <button
            type="button"
            onClick={() => {
              onOpenChange(false);
              onReport?.();
            }}
            className="flex w-full items-center gap-3 rounded-rmd px-2 py-3 text-left text-body transition-colors duration-state ease-calm hover:bg-white/5"
          >
            <Flag size={18} strokeWidth={1.75} className="text-like" />
            <span className="text-like">Report</span>
          </button>
        </div>

        <button
          type="button"
          onClick={() => onOpenChange(false)}
          className="mt-4 w-full rounded-full bg-surface-2 py-3 text-label text-ink transition-colors duration-state ease-calm hover:bg-white/12 active:scale-[0.98]"
        >
          Cancel
        </button>
      </div>
    </Sheet>
  );
}
