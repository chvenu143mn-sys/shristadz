"use client";

import { Star, ExternalLink, Tag } from "lucide-react";
import type { Product } from "@/types";
import { Sheet } from "@/components/ui/Sheet";
import { Button } from "@/components/ui/Button";
import { Badge } from "@/components/ui/Badge";
import { useToast } from "@/components/ui/Toast";

type ProductSheetProps = {
  product: Product | null;
  onOpenChange: (open: boolean) => void;
};

export function ProductSheet({ product, onOpenChange }: ProductSheetProps) {
  return (
    <Sheet open={!!product} onOpenChange={onOpenChange}>
      {product && <Content product={product} onOpenChange={onOpenChange} />}
    </Sheet>
  );
}

function Content({ product, onOpenChange }: { product: Product; onOpenChange: (open: boolean) => void }) {
  const discount = product.compareAtPrice
    ? Math.round((1 - product.price / product.compareAtPrice) * 100)
    : 0;
  const { toast } = useToast();

  const openExternal = () => {
    window.open(product.sourceUrl, "_blank", "noopener,noreferrer");
    toast(`Opening ${product.brand}`);
    onOpenChange(false);
  };

  return (
    <div className="flex flex-col overflow-y-auto no-scrollbar">
      <header className="flex items-center gap-4 px-5 pb-4 pt-1">
        <div className="h-20 w-20 shrink-0 overflow-hidden rounded-rmd bg-surface-2">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={product.imageUrl} alt={product.title} className="h-full w-full object-cover" />
        </div>
        <div className="min-w-0 flex-1">
          <span className="text-caption text-ink-3">{product.brand}</span>
          <h2 className="mt-0.5 text-headline leading-tight text-ink">{product.title}</h2>
          {product.reviewCount > 0 && (
            <div className="mt-1.5 flex items-center gap-2">
              <div className="flex items-center gap-1 text-caption text-ink-2">
                <Star size={13} className="text-accent" fill="currentColor" />
                <span className="font-semibold tabular-nums text-ink">{product.rating}</span>
                <span className="text-ink-3">·</span>
                <span className="tabular-nums">{product.reviewCount.toLocaleString()}</span>
              </div>
            </div>
          )}
        </div>
      </header>

      <div className="px-5 pb-3">
        <div className="flex flex-wrap items-end gap-2">
          <div className="flex flex-col">
            <span className="text-micro font-semibold text-ink-3">
              Price
            </span>
            <span className="mt-0.5 text-title font-bold tracking-tight text-ink">₹{product.price.toLocaleString("en-IN")}</span>
          </div>
          {product.compareAtPrice && (
            <>
              <span className="pb-0.5 text-body text-ink-3 line-through">₹{product.compareAtPrice.toLocaleString("en-IN")}</span>
              <Badge variant="accent">-{discount}%</Badge>
            </>
          )}
        </div>
        <p className="mt-2 text-body leading-snug text-ink-2">
          {product.description ||
            `The ${product.title} from ${product.brand}. Tap to visit the brand and check current pricing, availability, and details.`}
        </p>
      </div>

      <div className="flex flex-wrap gap-1.5 px-5 pb-4">
        {product.tags.map((t) => (
          <Badge key={t} variant="muted">#{t}</Badge>
        ))}
      </div>

      <div className="mx-5 h-px bg-line" />

      <div className="px-5 py-4">
        <div className="flex items-center gap-2 text-caption text-ink-3">
          <Tag size={13} strokeWidth={1.75} />
          <span>Getnayi is not a store. We link to the brand you choose.</span>
        </div>
      </div>

      <div className="sticky bottom-0 mt-auto flex gap-2 border-t border-line bg-surface px-5 py-3.5 pb-[calc(14px+env(safe-area-inset-bottom))]">
        <Button fullWidth size="lg" onClick={openExternal}>
          View at {product.brand}
          <ExternalLink size={16} strokeWidth={1.75} />
        </Button>
      </div>
    </div>
  );
}
