import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { getCurrentUser } from "@/lib/session";
import ConsentClient from "./ConsentClient";

export const dynamic = "force-dynamic";

export default async function ConsentPage() {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  const supabase = await createClient();

  const { data, error } = await supabase
    .from("user_consents")
    .select("purpose, status, granted_at, withdrawn_at")
    .eq("user_id", user.id)
    .order("purpose");

  if (error) console.error("[settings/legal/consent] load failed:", error.message);

  const rows = (data ?? []).map((c) => ({
    purpose: String(c.purpose ?? ""),
    status: String(c.status ?? ""),
    granted_at: (c.granted_at as string | null) ?? null,
    withdrawn_at: (c.withdrawn_at as string | null) ?? null,
  }));

  return <ConsentClient initialConsents={rows} />;
}
