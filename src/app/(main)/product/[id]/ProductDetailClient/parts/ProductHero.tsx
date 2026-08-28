"use client";

import { Package } from "lucide-react";
import type { ProductDetailProduct } from "@/features/products/productDetail";
import { OptimizedImage } from "@/components/ui/OptimizedImage";

type ProductHeroProps = {
  product: ProductDetailProduct;
  imageSrc: string | null;
};

export function ProductHero({ product, imageSrc }: ProductHeroProps) {
  return (
    <div className="pd-hero">
      {imageSrc ? (
        <OptimizedImage src={imageSrc} alt={product.title} aspectRatio="1/1" priority />
      ) : (
        <div className="pd-hero-fallback">
          <Package size={40} strokeWidth={1.5} aria-hidden />
        </div>
      )}
    </div>
  );
}
