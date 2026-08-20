"use client";

import { Carousel } from "@/components/ui/Carousel";

export type RailProduct = {
  id: string;
  title: string;
  price: number;
  imageUrl: string;
  url: string;
  isAffiliate: boolean;
  storeName: string | null;
  goodFor: string | null;
  skipIf: string | null;
  urlCheckedAt: string | null;
};

function checkedLabel(urlCheckedAt: string | null): string | null {
  if (!urlCheckedAt) return null;
  const checked = new Date(urlCheckedAt);
  if (Number.isNaN(checked.getTime())) return null;
  const now = new Date();
  const sameDay =
    checked.getFullYear() === now.getFullYear() &&
    checked.getMonth() === now.getMonth() &&
    checked.getDate() === now.getDate();
  return sameDay
    ? "Link checked today"
    : `Link checked ${checked.getDate()} ${checked.toLocaleDateString("en-US", { month: "short" })}`;
}

type ProductRailProps = {
  products: RailProduct[];
  onOpen?: (product: RailProduct) => void;
};

export function ProductRail({ products, onOpen }: ProductRailProps) {
  if (products.length === 0 || !onOpen) return null;

  return (
    <div className="absolute bottom-[140px] left-0 right-0 z-chrome" data-testid="product-rail">
      <Carousel
        items={products}
        ariaLabel="Products on this video"
        renderItem={(product) => (
          <button
            type="button"
            onClick={() => onOpen(product)}
            aria-label={`Open ${product.title}`}
            className="flex h-16 w-[200px] items-center gap-2.5 rounded-rmd bg-black/30 px-2 py-1 text-left backdrop-blur-md transition-colors duration-state ease-calm hover:bg-black/40"
          >
            <span className="h-10 w-10 shrink-0 overflow-hidden rounded-rsm bg-surface-2">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={product.imageUrl} alt="" className="h-full w-full object-cover" />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block truncate text-caption text-white">{product.title}</span>
              <span className="block truncate text-caption font-bold text-white tabular-nums">
                ₹{product.price}
                {product.storeName ? ` · ${product.storeName}` : ""}
              </span>
              <span className="block text-micro text-white/60">
                {product.isAffiliate
                  ? "Affiliate link"
                  : checkedLabel(product.urlCheckedAt) ?? "Link checked"}
              </span>
            </span>
          </button>
        )}
      />
    </div>
  );
}
