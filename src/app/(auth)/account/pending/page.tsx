import { noindexMetadata } from "@/lib/seo";

import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/session";
import { getMyAccountStatus } from "@/lib/account-lifecycle";
import { purgeIfDue } from "@/lib/account-purge";
import PendingClient from "./PendingClient";

export const dynamic = "force-dynamic";

export const metadata = noindexMetadata("Account pending review");

export default async function AccountPendingPage() {
  const user = await getCurrentUser();
  if (!user) redirect("/login");

  const purged = await purgeIfDue(user.id);
  const status = await getMyAccountStatus();

  if (!purged && status?.accountStatus !== "DELETION_PENDING") redirect("/settings/account");
  if (purged) redirect("/login?deleted=1");

  return <PendingClient purgeAt={status?.purgeAt ?? null} />;
}
