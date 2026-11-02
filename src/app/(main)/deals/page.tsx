import type { Metadata } from "next";
import { loadDeals } from "@/features/deals/loadDeals";
import { DealsClient } from "@/features/deals/DealsClient";
import "@/features/deals/deals.css";

export const metadata: Metadata = {
  title: "Deals",
  description: "Live deals from brands on Getnayi  -  discounts, coupons and limited offers.",
  alternates: { canonical: "/deals" },
};

export default async function DealsPage() {
  let data: Awaited<ReturnType<typeof loadDeals>> & { error: boolean };
  try {
    data = { ...(await loadDeals()), error: false };
  } catch (error) {
    console.error("[deals] load failed:", error);
    data = { items: [], categories: [], error: true };
  }
  return <DealsClient initialItems={data.items} categories={data.categories} error={data.error} />;
}
