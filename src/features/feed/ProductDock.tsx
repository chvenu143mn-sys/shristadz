"use client";

import { Scale } from "lucide-react";
import { Carousel } from "@/components/ui/Carousel";
import { checkedLabel } from "@/lib/product-url";
import { formatPrice } from "@/utils/format";
import { useCompare } from "@/features/products/compareStore";

export type RailProduct = {
  id: string;
  title: string;
  price: number;
  imageUrl: string;
  realImageUrl: string | null;
  url: string;
  isAffiliate: boolean;
  storeName: string | null;
  goodFor: string | null;
  skipIf: string | null;
  urlCheckedAt: string | null;
  variant?: string | null;
  quantity?: string | null;
};

type ProductRailProps = {
  products: RailProduct[];
  onOpen?: (product: RailProduct) => void;
};

export function ProductRail({ products, onOpen }: ProductRailProps) {
  const { ids, toggle } = useCompare();
  if (products.length === 0 || !onOpen) return null;

  return (
    <div className="absolute bottom-[140px] left-0 right-0 z-chrome" data-testid="product-rail">
      <Carousel
        items={products}
        ariaLabel="Products on this video"
        renderItem={(product) => {
          const added = ids.includes(product.id);
          return (
            <div className="relative w-[200px] shrink-0">
              <button
                type="button"
                onClick={() => onOpen(product)}
                aria-label={`Open ${product.title}`}
                className="flex h-16 w-full items-center gap-2.5 rounded-rmd bg-black/30 px-2 py-1 text-left backdrop-blur-md transition-colors duration-state ease-calm hover:bg-black/40"
              >
                <span className="h-10 w-10 shrink-0 overflow-hidden rounded-rsm bg-surface-2">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={product.imageUrl} alt="" className="h-full w-full object-cover" />
                </span>
                <span className="min-w-0 flex-1 pr-6">
                  <span className="block truncate text-caption text-white">{product.title}</span>
                  <span className="block truncate text-caption font-bold text-white tabular-nums">
                    {formatPrice(product.price)}
                    {product.storeName ? ` · ${product.storeName}` : ""}
                  </span>
                  <span className="block text-micro text-white/60">
                    {product.isAffiliate
                      ? "Affiliate link"
                      : checkedLabel(product.urlCheckedAt) ?? "Link checked"}
                  </span>
                </span>
              </button>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  toggle(product.id);
                }}
                aria-label={added ? "Remove from compare" : "Add to compare"}
                aria-pressed={added}
                title={added ? "Compare se hatao" : "Compare karo"}
                className={
                  added
                    ? "absolute right-1 top-1 flex h-7 w-7 items-center justify-center rounded-full bg-white text-black shadow"
                    : "absolute right-1 top-1 flex h-7 w-7 items-center justify-center rounded-full bg-white/20 text-white backdrop-blur hover:bg-white hover:text-black"
                }
              >
                <Scale size={12} strokeWidth={2} />
              </button>
            </div>
          );
        }}
      />
    </div>
  );
}
