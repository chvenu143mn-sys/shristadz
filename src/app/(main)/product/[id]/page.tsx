import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { cache } from "react";
import { createClient } from "@/lib/supabase/server";
import { productDetailFromRpc } from "@/features/products/productDetail";
import { LoadError } from "@/components/states/LoadError";
import { ProductDetailClient } from "./ProductDetailClient";
import { colors as C } from "@/design-system";

const loadProduct = cache(async function loadProduct(id: string) {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("get_product_detail", { p_product_id: id });
  if (error) throw error;
  return productDetailFromRpc(data as Record<string, unknown> | null | undefined);
});

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
  const { id } = await params;
  const detail = await loadProduct(id).catch(() => null);
  if (!detail) return { title: "Product not found" };
  const title = detail.product.title.slice(0, 80) || "Product - Getnayi";
  const description = (detail.product.description ?? detail.video?.title ?? "").slice(0, 160) || `Buy ${detail.product.title} on Getnayi`;
  return {
    title,
    description,
    openGraph: {
      title,
      description,
      type: "website",
      url: `/product/${id}`,
      images: detail.product.imageUrl ?? detail.video?.thumbnailUrl ? [{ url: detail.product.imageUrl ?? detail.video?.thumbnailUrl ?? "" }] : undefined,
      siteName: "Getnayi",
    },
    twitter: { card: "summary_large_image", title, description, images: detail.product.imageUrl ?? detail.video?.thumbnailUrl ? [{ url: detail.product.imageUrl ?? detail.video?.thumbnailUrl ?? "" }] : undefined },
  };
}

export default async function ProductPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;

  let detail: Awaited<ReturnType<typeof loadProduct>>;
  try {
    detail = await loadProduct(id);
  } catch (error) {
    console.error("[product] load failed:", (error as Error)?.message);
    return (
      <div style={{ maxWidth: 960, margin: "0 auto", padding: "0 16px 48px", color: C.ink }}>
        <LoadError
          title="Couldn't load this product"
          description="Something went wrong while fetching the product. Check your connection and try again."
        />
      </div>
    );
  }

  if (!detail) notFound();
  return (
    <div style={{ maxWidth: 960, margin: "0 auto", padding: "0 16px 48px", color: C.ink }}>
      <ProductDetailClient detail={detail} />
    </div>
  );
}
