import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { cache } from "react";
import { loadDeal } from "@/features/deals/loadDeal";
import { DealDetailClient } from "./DealDetailClient";

export const dynamic = "force-dynamic";

const getDeal = cache(loadDeal);

type Params = { params: Promise<{ id: string }> };

export async function generateMetadata({ params }: Params): Promise<Metadata> {
  const { id } = await params;
  const deal = await getDeal(id).catch(() => null);
  if (!deal) return { title: "Deal not found - Getnayi" };
  const title = deal.title.slice(0, 80) || "Deal - Getnayi";
  const description = (deal.description ?? "").slice(0, 160) || `See this deal from ${deal.brand.name} on Getnayi`;
  return {
    title,
    description,
    alternates: { canonical: `/deals/${id}` },
    openGraph: {
      title,
      description,
      type: "website",
      url: `/deals/${id}`,
      images: deal.imageUrl ? [{ url: deal.imageUrl }] : undefined,
      siteName: "Getnayi",
    },
    robots: { index: false },
  };
}

export default async function DealPage({ params }: Params) {
  const { id } = await params;
  const deal = await getDeal(id).catch(() => null);
  if (!deal) notFound();
  return <DealDetailClient deal={deal} />;
}
