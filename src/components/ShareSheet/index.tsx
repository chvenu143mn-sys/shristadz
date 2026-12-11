"use client";

import { useState } from "react";
import { X } from "lucide-react";
import { Sheet } from "@/lib/ui/Sheet";
import { useToast } from "@/lib/ui/Toast";
import "@/features/ui/ui.css";
import { withAttribution as withAttributionLib } from "@/lib/share";
import { sendFeedEvents } from "@/features/feednext/interactions";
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
  creatorName?: string | null;
  creatorImage?: string | null;
  thumbnailUrl?: string | null;
  productTitle?: string | null;
  productImage?: string | null;
  price?: string | null;
  mrp?: string | null;
  discount?: string | null;
  coupon?: string | null;
  store?: string | null;
  videoId?: string | null;
  playbackUrl?: string | null;
  onReport?: () => void;
};

function withAttribution(url: string, source: string, creatorHandle?: string | null): string {
  return withAttributionLib(url, source, creatorHandle);
}

export function ShareSheet({ open, onOpenChange, title, url, context, creatorHandle, creatorName, productTitle, price, mrp, discount, coupon, store, videoId, playbackUrl, onReport }: ShareSheetProps) {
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
        const priceLine = [price && store ? `${price} · ${store}` : price || store, mrp ? `MRP ${mrp}` : null, discount, coupon ? `Coupon ${coupon}` : null].filter(Boolean).join(" · ");
        const enrichedTitle = [context, priceLine].filter(Boolean).join(" · ");
        const shareText = enrichedTitle ? `${enrichedTitle}\n${title}` : title;
        await navigator.share({ title: shareText, text: shareText, url: withAttribution(url, "native", creatorHandle) });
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
    if (videoId) {
      try { sendFeedEvents([{ type: "share", targetId: videoId, meta: { channel: target.id } }]); } catch {
        // Analytics only: a dropped share event must not stop the share target from opening.
      }
      fetch(`/api/videos/${encodeURIComponent(videoId)}/share`, { method: "POST" }).catch(() => {});
    }
    if (target.id === "copy") {
      void copyLink();
      return;
    }
    if (target.id === "more") {
      void nativeShare();
      return;
    }
    if (target.id === "whatsapp" && (price || store || mrp || discount || coupon)) {
      const priceLine = [price && store ? `${price} · ${store}` : price || store, mrp ? `MRP ${mrp}` : null, discount, coupon ? `Coupon ${coupon}` : null].filter(Boolean).join(" · ");
      const waContext = [context, priceLine].filter(Boolean).join("\n");
      const waText = waContext ? `${waContext}\n\n${title}\n${withAttribution(url, "wa", creatorHandle)}` : `${title}\n${withAttribution(url, "wa", creatorHandle)}`;
      window.open(`https://wa.me/?text=${encodeURIComponent(waText)}`, "_blank", "noopener,noreferrer");
      onOpenChange(false);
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

  const metaLine = [
    context || title,
    context ? title : null,
    creatorName || (creatorHandle ? `@${creatorHandle}` : null),
    productTitle && productTitle !== title ? productTitle : null,
    [price && store ? `${price} · ${store}` : price || store, mrp ? `MRP ${mrp}` : null, discount, coupon ? `Coupon ${coupon}` : null].filter(Boolean).join(" · ") || null,
  ]
    .filter(Boolean)
    .join(" · ");

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <div className="share-body">
        <div className="share-head">
          <div className="share-head__text">
            <h2 className="share-title">Share</h2>
            {metaLine ? <p className="share-sub">{metaLine}</p> : null}
          </div>
          <button type="button" aria-label="Close" onClick={() => onOpenChange(false)} className="ui-sheet-close">
            <X size={17} strokeWidth={1.9} />
          </button>
        </div>

        <ShareTargets shareTargets={shareTargets} onPick={onPick} />

        <p className="share-progress">Only the link and caption travel with the share. Nothing else leaves Getnayi.</p>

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
