"use client";

import { useRouter } from "next/navigation";
import { Carousel } from "@/components/ui/Carousel";
import { useFeedAuth } from "@/providers/feed-context";

type Product = {
  id: string;
  title: string;
  price: number;
  imageUrl: string;
  url: string;
};

export function ProductRail({ products }: { products: Product[] }) {
  const router = useRouter();
  const { authState } = useFeedAuth();

  if (products.length === 0) return null;

  const openProduct = (product: Product) => {
    if (authState !== "AUTHENTICATED") {
      const redirect = encodeURIComponent(`/product/${product.id}`);
      router.push(`/login?redirect=${redirect}`);
      return;
    }
    router.push(`/product/${product.id}`);
  };

  return (
    <div className="absolute bottom-[140px] left-0 right-0 z-chrome" data-testid="product-rail">
      <Carousel
        items={products}
        ariaLabel="Products on this video"
        renderItem={(product) => (
          <button
            type="button"
            onClick={() => openProduct(product)}
            aria-label={`Open ${product.title}`}
            className="glass flex h-16 w-[200px] items-center gap-2.5 rounded-rmd px-2 py-1 text-left transition-colors duration-state ease-calm hover:brightness-125"
          >
            <span className="h-10 w-10 shrink-0 overflow-hidden rounded-rsm bg-surface-2">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={product.imageUrl} alt="" className="h-full w-full object-cover" />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block truncate text-caption text-white">{product.title}</span>
              <span className="block text-caption font-bold text-white tabular-nums">
                ₹{product.price}
              </span>
            </span>
          </button>
        )}
      />
    </div>
  );
}
