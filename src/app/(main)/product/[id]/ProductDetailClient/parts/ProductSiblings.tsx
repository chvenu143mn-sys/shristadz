"use client";

import Link from "next/link";
import { Package } from "lucide-react";
import type { ProductDetail } from "@/features/products/productDetail";
import { OptimizedImage } from "@/components/ui/OptimizedImage";
import { formatPrice } from "@/utils/format";
import { HINGLISH } from "@/lib/copy";

type ProductSiblingsProps = {
  siblings: ProductDetail["siblings"];
};

export function ProductSiblings({ siblings }: ProductSiblingsProps) {
  return (
    <>
      {siblings.length > 0 && (
        <div className="pd-siblings">
          <h2 className="pd-siblings-head">{HINGLISH.moreProducts}</h2>
          <p className="pd-siblings-sub">{HINGLISH.moreProductsSub}</p>
          <div className="pd-siblings-rail">
            {siblings.map((s) => (
              <Link key={s.id} href={`/product/${s.id}`} className="pd-sibling-card">
                <span className="pd-sibling-img">
                  {s.imageUrl ? (
                    <OptimizedImage src={s.imageUrl} alt="" />
                  ) : (
                    <Package size={20} strokeWidth={1.5} aria-hidden style={{ color: "rgba(255,255,255,.48)" }} />
                  )}
                </span>
                <span className="pd-sibling-meta">
                  <span className="pd-sibling-title">{s.title}</span>
                  {s.price && <span className="pd-sibling-price">{formatPrice(s.price)}</span>}
                </span>
              </Link>
            ))}
          </div>
        </div>
      )}
    </>
  );
}
