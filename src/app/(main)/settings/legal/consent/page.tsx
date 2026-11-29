import { noindexMetadata } from "@/lib/seo";

import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { getCurrentUser } from "@/lib/session";
import ConsentClient from "./ConsentClient";

export const dynamic = "force-dynamic";

export const metadata = noindexMetadata("Privacy & consent");

export default async function ConsentPage() {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  const supabase = await createClient();

  const { data, error } = await supabase.rpc("get_my_consents");

  if (error) console.error("[settings/legal/consent] load failed:", error.message);

  const list = Array.isArray(data) ? (data as unknown as Record<string, unknown>[]) : [];
  const rows = list.map((c: Record<string, unknown>) => ({
    purpose: String(c.purpose ?? ""),
    status: String(c.status ?? ""),
    granted_at: (c.granted_at as string | null) ?? null,
    withdrawn_at: (c.withdrawn_at as string | null) ?? null,
  }));

  return <ConsentClient initialConsents={rows} />;
}
