"use client";

import { useState } from "react";
import { X } from "lucide-react";
import { Sheet } from "@/lib/ui/Sheet";
import { useToast } from "@/lib/ui/Toast";
import "@/features/ui/ui.css";
import { withAttribution as withAttributionLib } from "@/lib/share";
import { sendFeedEvents } from "@/features/feednext/interactions";
import { getShareTargets, type ShareTarget } from "./lib/shareTargets";
import { colors } from "@/design-system";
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

export function ShareSheet({ open, onOpenChange, title, url, context, creatorHandle, creatorName, creatorImage, thumbnailUrl, productTitle, productImage, price, mrp, discount, coupon, store, videoId, playbackUrl, onReport }: ShareSheetProps) {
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

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <div style={{ padding: "4px 20px 24px" }}>
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 14 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img loading="lazy" decoding="async" src="/brand/getnayi-mark.svg" alt="" width={22} height={22} style={{ width: 22, height: 22, display: "block" }} />
            <h2 style={{ fontSize: 16, fontWeight: 700, letterSpacing: "-0.02em", color: colors.ink }}>Share on Getnayi</h2>
          </div>
          <button type="button" aria-label="Close" onClick={() => onOpenChange(false)} className="ui-sheet-close">
            <X size={17} strokeWidth={1.75} />
          </button>
        </div>

        {(title || context) && (
          <div style={{ marginBottom: 16, borderRadius: "var(--radius-rmd)", border: "1px solid var(--color-line)", background: colors.surface, overflow: "hidden" }}>
            <div style={{ display: "flex", gap: 12, padding: 12 }}>
              {(thumbnailUrl || productImage) && (
                // eslint-disable-next-line @next/next/no-img-element
                <img loading="lazy" decoding="async" src={(productImage || thumbnailUrl) as string} alt="" width={56} height={56} style={{ width: 56, height: 56, borderRadius: "var(--radius-rmd)", objectFit: "cover", background: colors.surface2, flex: "none" }} />
              )}
              <div style={{ minWidth: 0, flex: 1 }}>
                {context && <p style={{ margin: 0, fontSize: 12, fontWeight: 600, lineHeight: 1.35, color: colors.ink }}>{context}</p>}
                <p style={{ margin: context ? "4px 0 0" : 0, fontSize: 12, lineHeight: 1.4, color: creatorName ? "var(--color-ink2)" : "var(--color-ink3)", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{title}</p>
                {(creatorName || creatorHandle) && (
                  <p style={{ margin: "3px 0 0", fontSize: 11, color: "var(--color-ink3)" }}>by {creatorName || `@${creatorHandle}`}</p>
                )}
                {(price || store || mrp || discount || coupon) && (
                  <p style={{ margin: "4px 0 0", fontSize: 12, fontWeight: 700, color: colors.ink, display: "flex", flexWrap: "wrap", gap: 6, alignItems: "center" }}>
                    {price ? <span>{price}</span> : null}{price && store ? <span style={{ color: "var(--color-ink3)" }}>·</span> : null}{store ? <span style={{ color: "var(--color-ink3)" }}>{store}</span> : null}
                    {mrp ? <s style={{ color: "var(--color-ink3)", fontWeight: 400 }}>{mrp}</s> : null}
                    {discount ? <span style={{ color: colors.accent, background: "var(--color-accent-soft)", padding: "2px 6px", borderRadius: "var(--radius-full)", fontSize: 11 }}>{discount}</span> : null}
                    {coupon ? <span style={{ display: "inline-flex", alignItems: "center", gap: 4, border: "1px dashed var(--color-line-strong)", padding: "2px 6px", borderRadius: "var(--radius-full)", fontSize: 11 }}>{coupon}</span> : null}
                  </p>
                )}
                {productTitle && productTitle !== title && (
                  <p style={{ margin: "2px 0 0", fontSize: 11, color: "var(--color-ink3)", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{productTitle}</p>
                )}
              </div>
            </div>
            <div style={{ display: "flex", alignItems: "center", gap: 6, padding: "8px 12px", borderTop: "1px solid var(--color-line-soft)", background: "var(--color-line-soft)" }}>
              <span style={{ fontSize: 12, fontWeight: 600, color: "var(--color-ink3)" }}>Getnayi</span>
              <span style={{ fontSize: 11, color: "var(--color-ink3)" }}> -  Short-form video product discovery</span>
            </div>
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
