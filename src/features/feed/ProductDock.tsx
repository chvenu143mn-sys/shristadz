"use client";

import { useRouter } from "next/navigation";
import { cn } from "@/utils/cn";
import { useFeedAuth } from "@/providers/feed-context";

type ProductDockProps = {
  product: {
    title: string;
    price: number;
    imageUrl: string;
    url: string;
  };
};

export function ProductDock({ product }: ProductDockProps) {
  const router = useRouter();
  const { authState } = useFeedAuth();

  const handleClick = () => {
    if (authState !== "AUTHENTICATED") {
      // Auth-gated: signed-in users unlock product links. Send them to the gate,
      // carrying the product URL so they land back where they were.
      const redirect = encodeURIComponent(`/feed?product=${encodeURIComponent(product.url)}`);
      router.push(`/login?redirect=${redirect}`);
      return;
    }

    // Signed-in: open the merchant link in a new tab (Phase 1: external links only)
    window.open(product.url, "_blank", "noopener,noreferrer");
  };

  return (
    <div className="absolute bottom-[140px] left-0 z-chrome p-4 pb-16">
      <button
        type="button"
        onClick={handleClick}
        aria-label={`Open ${product.title}`}
        data-testid="product-dock"
        className={cn(
          "flex w-full items-center gap-2.5 rounded-rmd border border-white/10 bg-black/30 px-2 py-1 text-left backdrop-blur-xl",
          "transition-colors duration-state ease-calm hover:bg-black/40"
        )}
      >
        <span className="h-9 w-9 shrink-0 overflow-hidden rounded-rsm bg-surface-2">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={product.imageUrl}
            alt=""
            className="h-full w-full object-cover"
          />
        </span>
        <span className="min-w-0 flex-1 truncate text-label text-white">{product.title}</span>
        <span className="shrink-0 text-caption font-bold text-white tabular-nums">₹{product.price}</span>
      </button>
    </div>
  );
}
