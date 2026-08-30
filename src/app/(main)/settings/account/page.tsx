import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/session";
import { AccountDataClient } from "./AccountDataClient";

export const dynamic = "force-dynamic";

export default async function AccountDataPage() {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  return <AccountDataClient />;
}
