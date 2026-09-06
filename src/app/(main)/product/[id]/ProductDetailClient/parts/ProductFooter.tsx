"use client";

import { Flag } from "lucide-react";
import type { Dispatch, SetStateAction } from "react";
import type { ProductDetailProduct } from "@/features/products/productDetail";
import { DupesSection } from "@/features/products/DupesSection";
import { ProductQA } from "@/features/products/ProductQA";
import { ReportSheet } from "@/components/ReportSheet";
import { ReportButton } from "@/components/ReportButton";

type ProductFooterProps = {
  product: ProductDetailProduct;
  reportOpen: boolean;
  setReportOpen: Dispatch<SetStateAction<boolean>>;
};

export function ProductFooter({ product, reportOpen, setReportOpen }: ProductFooterProps) {
  const closeReport = () => setReportOpen(false);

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
          onOpenChange={closeReport}
        />
      </div>

      <ReportSheet
        target={reportOpen ? { id: product.id, type: "product", title: product.title } : { id: "", type: "product" }}
        onOpenChange={closeReport}
      />
    </>
  );
}
