import type { Metadata } from "next";
import { loadDeals } from "@/features/deals/loadDeals";
import { DealsClient } from "@/features/deals/DealsClient";
import "@/features/deals/deals.css";

export const metadata: Metadata = {
  title: "Deals",
  description: "Live deals from brands on Getnayi — discounts, coupons and limited offers.",
  alternates: { canonical: "/deals" },
};

export default async function DealsPage() {
  let data;
  try {
    data = await loadDeals();
  } catch (error) {
    console.error("[deals] load failed:", error);
    data = { items: [], categories: [], hasDeals: false };
  }
  return <DealsClient initialItems={data.items} categories={data.categories} />;
}
