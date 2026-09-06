"use client";

import { Flag } from "lucide-react";
import type { ProductDetailProduct } from "@/features/products/productDetail";
import { DupesSection } from "@/features/products/DupesSection";
import { ProductQA } from "@/features/products/ProductQA";
import { ReportButton } from "@/components/ReportButton";

type ProductFooterProps = {
  product: ProductDetailProduct;
};

export function ProductFooter({ product }: ProductFooterProps) {
  return (
    <>
      <div className="pd-dupes">
        <DupesSection productId={product.id} currentPrice={product.price} />
      </div>

      <div className="pd-qa">
        <ProductQA productId={product.id} />
      </div>

      <div className="pd-report">
        <ReportButton
          target={{ id: product.id, type: "product", title: product.title }}
        />
      </div>
    </>
  );
}
