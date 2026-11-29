import { noindexMetadata } from "@/lib/seo";

import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/session";
import { getMyAccountStatus } from "@/lib/account-lifecycle";
import ReactivateClient from "./ReactivateClient";

export const dynamic = "force-dynamic";

export const metadata = noindexMetadata("Reactivate account");

export default async function AccountReactivatePage() {
  const user = await getCurrentUser();
  if (!user) redirect("/login");

  const status = await getMyAccountStatus();
  if (status?.accountStatus !== "DEACTIVATED") redirect("/feed");

  return <ReactivateClient />;
}
