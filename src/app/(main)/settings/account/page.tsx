import { noindexMetadata } from "@/lib/seo";

import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/session";
import { getMyAccountStatus } from "@/lib/account-lifecycle";
import { purgeIfDue } from "@/lib/account-purge";
import AccountControlClient from "./AccountControlClient";

export const dynamic = "force-dynamic";

export const metadata = noindexMetadata("Account settings");

export default async function AccountDataPage() {
  const user = await getCurrentUser();
  if (!user) redirect("/login");

  // Lazy purge: if this account's grace window has expired, finish deletion now.
  await purgeIfDue(user.id);

  const status = await getMyAccountStatus();

  return (
    <AccountControlClient
      status={status?.accountStatus ?? "ACTIVE"}
      purgeAt={status?.purgeAt ?? null}
      currentEmail={user.email}
    />
  );
}
