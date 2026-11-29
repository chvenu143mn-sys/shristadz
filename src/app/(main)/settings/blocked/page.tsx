import { noindexMetadata } from "@/lib/seo";

import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { getCurrentUser } from "@/lib/session";
import BlockedUsersClient from "./BlockedUsersClient";

export const dynamic = "force-dynamic";

export const metadata = noindexMetadata("Blocked accounts");

export default async function BlockedUsersPage() {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("get_my_blocked_users");
  if (error) console.error("[settings/blocked] get_my_blocked_users failed:", error.message);

  const rows = Array.isArray(data) ? (data as unknown as Record<string, unknown>[]) : [];
  const blocked = rows.map((b: Record<string, unknown>) => ({
    id: String(b.id ?? ""),
    name: String(b.name ?? ""),
    username: String(b.username ?? ""),
    avatarUrl: (b.image as string | undefined) ?? "",
    blockedAt: String(b.blockedAt ?? ""),
  }));

  return <BlockedUsersClient initialBlocked={blocked} />;
}
