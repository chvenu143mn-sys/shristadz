"use client";

import dynamic from "next/dynamic";
import { Flag } from "lucide-react";
import type { Dispatch, SetStateAction } from "react";
import type { ProductDetailProduct } from "@/features/products/productDetail";
import { DupesSection } from "@/features/products/DupesSection";
import { ProductQA } from "@/features/products/ProductQA";

const ReportSheet = dynamic(() => import("@/features/feed/components/ReportSheet").then((m) => m.ReportSheet), { ssr: false });

type ProductFooterProps = {
  product: ProductDetailProduct;
  reportOpen: boolean;
  setReportOpen: Dispatch<SetStateAction<boolean>>;
};

export function ProductFooter({ product, reportOpen, setReportOpen }: ProductFooterProps) {
  return (
    <>
      <div className="pd-dupes">
        <DupesSection productId={product.id} currentPrice={product.price} />
      </div>

      <div className="pd-qa">
        <ProductQA productId={product.id} />
      </div>

      <div className="pd-report">
        <button type="button" onClick={() => setReportOpen(true)} className="pd-report-btn">
          <Flag size={14} strokeWidth={1.75} />
          Report
        </button>
      </div>

      <ReportSheet productId={reportOpen ? product.id : null} onOpenChange={setReportOpen} />
    </>
  );
}
