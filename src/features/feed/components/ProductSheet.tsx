"use client";

import { ArrowUpRight, Flag, ShieldCheck } from "lucide-react";
import type { Product } from "@/types";
import { isAllowedProductUrl, parseStore } from "@/lib/product-url";
import { Sheet } from "@/components/ui/Sheet";
import { Button } from "@/components/ui/Button";
import { DisclosureChip } from "@/components/ui/DisclosureChip";
import { formatPrice } from "@/utils/format";

type ProductSheetProps = {
  product: Product | null;
  onOpenChange: (open: boolean) => void;
  onReportBadLink?: (productId: string) => void;
};

function sendCommerceEvent(type: "product_open" | "store_click", targetId: string) {
  try {
    fetch("/api/events/batch", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ events: [{ type, targetId, at: Date.now() }] }),
      keepalive: true,
    }).catch(() => {});
  } catch {}
}

export function ProductSheet({ product, onOpenChange, onReportBadLink }: ProductSheetProps) {
  return (
    <Sheet open={!!product} onOpenChange={onOpenChange}>
      {product && (
        <Content
          product={product}
          onOpenChange={onOpenChange}
          onReportBadLink={onReportBadLink}
        />
      )}
    </Sheet>
  );
}

function Content({
  product,
  onOpenChange,
  onReportBadLink,
}: {
  product: Product;
  onOpenChange: (open: boolean) => void;
  onReportBadLink?: (productId: string) => void;
}) {
  const store = product.sourceUrl ? parseStore(product.sourceUrl) : null;
  const canOpen = !!store?.approved && isAllowedProductUrl(product.sourceUrl);
  const price = Number(product.price);

  const openExternal = () => {
    if (!canOpen) return;
    sendCommerceEvent("store_click", product.id);
    window.open(product.sourceUrl, "_blank", "noopener,noreferrer");
  };

  return (
    <div className="flex flex-col">
      {product.realImageUrl ? (
        <div className="grid grid-cols-2 gap-2 px-5 pb-4 pt-1">
          <div>
            <div className="aspect-square w-full overflow-hidden rounded-rmd bg-surface-2">
              {product.imageUrl ? (
                /* eslint-disable-next-line @next/next/no-img-element */
                <img src={product.imageUrl} alt={`${product.title} store image`} className="h-full w-full object-cover" />
              ) : (
                <span className="flex h-full items-center justify-center text-micro text-ink-3">No store image</span>
              )}
            </div>
            <p className="mt-1.5 text-micro font-semibold text-ink">Store image</p>
            <p className="text-micro leading-tight text-ink-3">Official catalogue photo</p>
          </div>
          <div>
            <div className="aspect-square w-full overflow-hidden rounded-rmd bg-surface-2">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={product.realImageUrl} alt={`${product.title} photo from creator`} className="h-full w-full object-cover" />
            </div>
            <p className="mt-1.5 text-micro font-semibold text-ink">
              Your photo
              <span className="ml-1 font-medium text-like">Real</span>
            </p>
            <p className="text-micro leading-tight text-ink-3">The product the creator reviewed</p>
          </div>
        </div>
      ) : (
        <header className="flex items-center gap-4 px-5 pb-4 pt-1">
          <div className="h-20 w-20 shrink-0 overflow-hidden rounded-rmd bg-surface-2">
            {product.imageUrl && (
              /* eslint-disable-next-line @next/next/no-img-element */
              <img src={product.imageUrl} alt={product.title} className="h-full w-full object-cover" />
            )}
          </div>
          <div className="min-w-0 flex-1">
            <h2 className="text-headline leading-tight text-ink line-clamp-2">{product.title}</h2>
            {store && <p className="mt-1 text-caption text-ink-3">at {store.name}</p>}
          </div>
        </header>
      )}

      <div className="px-5 pb-1">
        {!product.realImageUrl && (
          <h2 className="mb-1 text-headline leading-tight text-ink">{product.title}</h2>
        )}
        {store && <p className="text-caption text-ink-3">at {store.name}</p>}
        <DisclosureChip
          value={product.disclosure}
          variant="surface"
          short={false}
          withIcon={false}
          className="mt-2"
        />
        <span className="text-title font-bold tracking-tight text-ink tabular-nums">
          {Number.isFinite(price) && price > 0 ? formatPrice(price) : "Price in video"}
        </span>
        <p className="mt-0.5 text-caption text-ink-3">Price shown by creator — may have changed at the store.</p>

        {(product.goodFor || product.skipIf) && (
          <div className="mt-3 space-y-1.5 rounded-rmd bg-surface-2 p-3.5">
            {product.goodFor && (
              <p className="text-body leading-snug text-ink-2">
                <span className="font-semibold text-ink">Good for:</span> {product.goodFor}
              </p>
            )}
            {product.skipIf && (
              <p className="text-body leading-snug text-ink-2">
                <span className="font-semibold text-ink">Skip if:</span> {product.skipIf}
              </p>
            )}
          </div>
        )}

        {product.isAffiliate && (
          <p className="mt-3 text-caption text-ink-3">Affiliate link — the creator may earn a commission.</p>
        )}

        <button
          type="button"
          onClick={() => onReportBadLink?.(product.id)}
          className="mt-3 flex items-center gap-1.5 text-caption font-medium text-ink-3 transition-colors duration-state ease-calm hover:text-ink-2"
        >
          <Flag size={12} strokeWidth={1.75} />
          Report bad link
        </button>
      </div>

      <div className="sticky bottom-0 mt-auto flex flex-col gap-2 px-5 py-3.5 pb-[calc(14px+env(safe-area-inset-bottom))]">
        {store ? (
          <>
            <p className="text-center text-caption text-ink-3">
              You&rsquo;ll complete your purchase on <span className="font-medium text-ink-2">{store.domain}</span>.
            </p>
            <Button fullWidth size="lg" disabled={!canOpen} onClick={openExternal}>
              Open on {store.name}
              <ArrowUpRight size={16} strokeWidth={1.75} />
            </Button>
          </>
        ) : (
          <p className="flex items-center justify-center gap-1.5 text-caption text-ink-3">
            <ShieldCheck size={13} strokeWidth={1.75} />
            Store link unavailable right now
          </p>
        )}
      </div>
    </div>
  );
}
