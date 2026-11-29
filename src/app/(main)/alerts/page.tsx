import { noindexMetadata } from "@/lib/seo";

import { redirect } from "next/navigation";

export const dynamic = "force-dynamic";

export const metadata = noindexMetadata("Notifications");

export default async function AlertsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const params = await searchParams;
  const qs = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (typeof value === "string") qs.set(key, value);
    else if (Array.isArray(value)) value.forEach((v) => qs.append(key, v));
  }
  const query = qs.toString();
  redirect(query ? `/activity?${query}` : "/activity");
}
