import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/session";
import { getMyAccountStatus } from "@/lib/account-lifecycle";
import DeleteAccountClient from "./DeleteAccountClient";

export const metadata: Metadata = {
  title: "Delete your account",
  description: "Request permanent deletion of your Getnayi account.",
  robots: { index: false, follow: false },
};

export const dynamic = "force-dynamic";

export default async function ExternalDeleteAccountPage() {
  // Signed-in users get the same verified flow; signed-out users must sign in
  // first (identity verification)  -  no account existence is ever revealed.
  const user = await getCurrentUser();
  if (!user) {
    redirect("/login?redirect=/delete-account&intent=delete");
  }
  const status = await getMyAccountStatus();
  return <DeleteAccountClient status={status?.accountStatus ?? "ACTIVE"} purgeAt={status?.purgeAt ?? null} />;
}
