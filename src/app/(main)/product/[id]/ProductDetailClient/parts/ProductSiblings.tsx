"use client";

import Link from "next/link";
import { Package } from "lucide-react";
import type { ProductDetail } from "@/features/products/productDetail";
import { OptimizedImage } from "@/lib/ui/OptimizedImage";
import { formatPrice } from "@/utils/format";
import { useContent } from "@/lib/use-content";

type Sibling = ProductDetail["siblings"][number];

type ProductSiblingsProps = {
  siblings: ProductDetail["siblings"];
  activeId?: string;
  onSelect?: (id: string) => void;
};

export function ProductSiblings({ siblings, activeId, onSelect }: ProductSiblingsProps) {
  const { entries: t } = useContent({
    "product.more_options": "More options",
    "product.more_options_sub": "Similar picks worth a look",
  });
  if (siblings.length <= 1) return null;

  const others = siblings.filter((s) => s.id !== activeId);

  return (
    <div className="pd-siblings">
      <h2 className="pd-siblings-head">{t["product.more_options"]}</h2>
      <p className="pd-siblings-sub">{t["product.more_options_sub"]}</p>
      <div className="pd-siblings-rail">
        {others.map((s) => {
          const discount =
            s.discountPercent && Number.isFinite(Number.parseFloat(s.discountPercent))
              ? Math.round(Number.parseFloat(s.discountPercent))
              : null;
          return (
            <Link
              key={s.id}
              href={`/product/${s.id}`}
              onClick={(e) => {
                if (onSelect) {
                  e.preventDefault();
                  onSelect(s.id);
                }
              }}
              className="pd-sibling-card"
            >
              <span className="pd-sibling-img">
                {s.imageUrl || s.realImageUrl ? (
                  <OptimizedImage src={s.imageUrl || s.realImageUrl || ""} alt="" />
                ) : (
                  <Package size={20} strokeWidth={1.5} aria-hidden style={{ color: "rgba(255,255,255,.48)" }} />
                )}
              </span>
              <span className="pd-sibling-meta">
                <span className="pd-sibling-title">{s.title}</span>
                {s.price && (
                  <span className="pd-sibling-price">
                    {formatPrice(s.price)}
                    {discount != null ? ` · ${discount}% off` : ""}
                    {s.couponCode ? ` · ${s.couponCode}` : ""}
                  </span>
                )}
              </span>
            </Link>
          );
        })}
      </div>
    </div>
  );
}
